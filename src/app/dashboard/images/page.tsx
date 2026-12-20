'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { HardDrive, PlusCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { PageHeader } from '@/components/shared/EmptyState';
import { DashboardSkeleton } from '@/components/shared/LoadingSkeletons';
import type { OSImageDTO } from '@/types';

export default function OsImagesPage() {
  const [images, setImages] = useState<OSImageDTO[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/images', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (d.error) throw new Error(d.error.message);
        setImages(d.images);
      })
      .catch((err) => toast.error(err instanceof Error ? err.message : 'Failed to load OS images.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading && images.length === 0) return <DashboardSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="OS Image Catalogue"
        description="Curated Linux distributions ready for instant virtual machine provisioning."
      />

      <div className="grid gap-5 md:grid-cols-2">
        {images.map((img) => (
          <Card key={img.imageId} className="flex flex-col">
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EEF2F3] text-[#6D828B] border border-[#DCE3E6]">
                    <HardDrive className="h-5 w-5" />
                  </div>
                  <div>
                    <CardTitle className="text-base">{img.name}</CardTitle>
                    <CardDescription className="font-mono text-xs">
                      {img.distribution} · v{img.version}
                    </CardDescription>
                  </div>
                </div>
                <Badge variant={img.status === 'ACTIVE' ? 'success' : 'muted'}>{img.status}</Badge>
              </div>
            </CardHeader>
            <CardContent className="flex-1 text-sm text-muted-foreground space-y-2">
              <p className="leading-relaxed">{img.description}</p>
              <p className="text-xs">
                Recommended minimum:{' '}
                <span className="font-semibold text-foreground">
                  {img.recommendedMinCpu} vCPU · {img.recommendedMinRam} GB RAM
                </span>
              </p>
            </CardContent>
            <CardFooter className="border-t border-border pt-3">
              <Button asChild size="sm" variant="outline" className="w-full">
                <Link href="/dashboard/create-vm">
                  <PlusCircle className="h-3.5 w-3.5" />
                  Launch with {img.name}
                </Link>
              </Button>
            </CardFooter>
          </Card>
        ))}
      </div>
    </div>
  );
}
