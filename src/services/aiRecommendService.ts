import { SYSTEM_CONFIG } from '@/config/systemConfig';
import { roundTo } from '@/lib/utils';
import type { AiRecommendationDTO } from '@/types';

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(val)));
}

function estimateHourlyCost(cpu: number, ram: number): number {
  return roundTo(
    cpu * SYSTEM_CONFIG.billing.cpuPerVcpuHour + ram * SYSTEM_CONFIG.billing.ramPerGbHour,
    2
  );
}

/**
 * Deterministic rule-based VM recommender.
 * Never bypasses validation and never creates a VM automatically.
 */
export function recommendVmRuleBased(prompt: string): AiRecommendationDTO {
  const lower = prompt.toLowerCase();

  // Extract approximate user/student count if mentioned (e.g., "40 students", "100 users")
  const countMatch = lower.match(/(\d+)\s*(students?|users?|concurrent|people|clients?|devs?)/);
  const userCount = countMatch ? Number.parseInt(countMatch[1], 10) : 0;

  let osImageId = 'ubuntu-24-04';
  let workloadCategory = 'General Purpose';
  let cpu = 2;
  let ram = 4;
  let rationale = 'Balanced default configuration for general development and coursework.';

  if (/(rhel|centos|rocky|redhat|enterprise|ci\/cd|jenkins|ansible|devops)/.test(lower)) {
    osImageId = 'rocky-linux-9';
    workloadCategory = 'Enterprise / DevOps';
    cpu = 4;
    ram = 8;
    rationale =
      'Rocky Linux 9 provides RHEL-compatible enterprise stability ideal for CI/CD runners, container tooling, and systems labs.';
  } else if (/(ml|machine learning|deep learning|ai |pytorch|tensorflow|data science|jupyter)/.test(lower)) {
    osImageId = 'ubuntu-22-04';
    workloadCategory = 'Data Science & ML';
    cpu = 8;
    ram = 16;
    rationale =
      'Ubuntu 22.04 LTS offers mature driver and package compatibility for PyTorch, TensorFlow, and Jupyter notebooks.';
  } else if (/(postgres|mysql|mongo|redis|database|sql|db |micro|lightweight|api only|nginx)/.test(lower)) {
    osImageId = 'debian-12';
    workloadCategory = 'Database / Lightweight Service';
    cpu = 2;
    ram = 8;
    rationale =
      'Debian 12 minimizes background OS overhead so maximum RAM remains available for database caches and services.';
  } else if (/(python|flask|django|fastapi|notebook|lab|class|workshop)/.test(lower)) {
    osImageId = 'ubuntu-24-04';
    workloadCategory = 'Academic Lab / Python';
    cpu = 4;
    ram = 8;
    rationale =
      'Ubuntu 24.04 LTS ships with modern Python tooling and broad package support suited for multi-user classroom labs.';
  } else if (/(web|node|next|react|express|mern|full.?stack|java|spring)/.test(lower)) {
    osImageId = 'ubuntu-24-04';
    workloadCategory = 'Web Application';
    cpu = 4;
    ram = 8;
    rationale =
      'Ubuntu 24.04 LTS pairs well with modern Node.js, Java, and reverse-proxy stacks for full-stack deployments.';
  }

  // Scale dynamically when student/user count is provided
  if (userCount >= 80) {
    cpu = Math.max(cpu, 12);
    ram = Math.max(ram, 24);
    rationale += ` Scaled up for ~${userCount} concurrent users.`;
  } else if (userCount >= 35) {
    cpu = Math.max(cpu, 6);
    ram = Math.max(ram, 12);
    rationale += ` Sized up for ~${userCount} concurrent students/users (~200–300 MB headroom each plus OS overhead).`;
  } else if (userCount >= 15) {
    cpu = Math.max(cpu, 4);
    ram = Math.max(ram, 8);
    rationale += ` Sized with headroom for ~${userCount} concurrent users.`;
  } else if (/(small|tiny|test|sandbox|hello|minimal|simple)/.test(lower)) {
    cpu = 1;
    ram = 2;
    rationale = 'Compact cost-efficient instance suitable for testing, demos, and lightweight scripts.';
  }

  // Enforce central single-host hardware ceilings
  cpu = clamp(cpu, SYSTEM_CONFIG.vmLimits.minCpu, SYSTEM_CONFIG.vmLimits.maxCpu);
  ram = clamp(ram, SYSTEM_CONFIG.vmLimits.minRamGb, SYSTEM_CONFIG.vmLimits.maxRamGb);

  const image =
    SYSTEM_CONFIG.initialOsImages.find((i) => i.imageId === osImageId) ??
    SYSTEM_CONFIG.initialOsImages[0];

  return {
    osImageId: image.imageId,
    osImageName: image.name,
    cpu,
    ram,
    estimatedHourlyCost: estimateHourlyCost(cpu, ram),
    rationale,
    workloadCategory,
    provider: 'RULE_BASED',
  };
}

/**
 * Optional external OpenAI-compatible LLM recommendation adapter.
 * Automatically and safely falls back to the deterministic rule-based recommender
 * when no API key is configured or if the external call fails.
 */
export async function recommendVmConfiguration(prompt: string): Promise<AiRecommendationDTO> {
  const apiUrl = process.env.AI_API_URL?.trim();
  const apiKey = process.env.AI_API_KEY?.trim();
  const model = process.env.AI_MODEL?.trim() || 'gpt-4o-mini';

  if (!apiUrl || !apiKey) {
    return recommendVmRuleBased(prompt);
  }

  try {
    const allowedImages = SYSTEM_CONFIG.initialOsImages.map((i) => i.imageId).join(', ');
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      signal: AbortSignal.timeout(6000),
      body: JSON.stringify({
        model,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: `You are NimbusLab's cloud VM sizing advisor. Return ONLY valid JSON with keys: osImageId (one of: ${allowedImages}), cpu (integer ${SYSTEM_CONFIG.vmLimits.minCpu}-${SYSTEM_CONFIG.vmLimits.maxCpu}), ram (integer ${SYSTEM_CONFIG.vmLimits.minRamGb}-${SYSTEM_CONFIG.vmLimits.maxRamGb}), workloadCategory (short string), rationale (1-2 concise sentences).`,
          },
          { role: 'user', content: prompt },
        ],
      }),
    });

    if (!response.ok) {
      return recommendVmRuleBased(prompt);
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawContent = data.choices?.[0]?.message?.content;
    if (!rawContent) {
      return recommendVmRuleBased(prompt);
    }

    const parsed = JSON.parse(rawContent) as {
      osImageId?: string;
      cpu?: number;
      ram?: number;
      workloadCategory?: string;
      rationale?: string;
    };

    const image =
      SYSTEM_CONFIG.initialOsImages.find((i) => i.imageId === parsed.osImageId) ??
      SYSTEM_CONFIG.initialOsImages[0];
    const cpu = clamp(
      Number(parsed.cpu) || 2,
      SYSTEM_CONFIG.vmLimits.minCpu,
      SYSTEM_CONFIG.vmLimits.maxCpu
    );
    const ram = clamp(
      Number(parsed.ram) || 4,
      SYSTEM_CONFIG.vmLimits.minRamGb,
      SYSTEM_CONFIG.vmLimits.maxRamGb
    );

    return {
      osImageId: image.imageId,
      osImageName: image.name,
      cpu,
      ram,
      estimatedHourlyCost: estimateHourlyCost(cpu, ram),
      rationale:
        typeof parsed.rationale === 'string' && parsed.rationale.trim().length > 0
          ? parsed.rationale.trim()
          : 'Recommended based on your described workload requirements.',
      workloadCategory:
        typeof parsed.workloadCategory === 'string' && parsed.workloadCategory.trim().length > 0
          ? parsed.workloadCategory.trim()
          : 'Custom Workload',
      provider: 'LLM',
    };
  } catch {
    return recommendVmRuleBased(prompt);
  }
}
