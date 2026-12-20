'use client';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#F5F5F2',
          color: '#342E1E',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          padding: '24px',
        }}
      >
        <div
          style={{
            maxWidth: '420px',
            width: '100%',
            background: '#FFFFFF',
            border: '1px solid #ECEAE4',
            borderRadius: '18px',
            padding: '32px',
            textAlign: 'center',
          }}
        >
          <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 600 }}>NimbusLab is temporarily unavailable</h2>
          <p style={{ marginTop: '10px', fontSize: '13.5px', color: '#6B6454', lineHeight: 1.6 }}>
            A critical application error occurred. No internal details have been exposed. Please retry shortly.
          </p>
          {error.digest ? (
            <p style={{ fontSize: '11px', color: '#8A8374' }}>Reference ID: {error.digest}</p>
          ) : null}
          <button
            onClick={reset}
            style={{
              marginTop: '20px',
              padding: '10px 20px',
              borderRadius: '10px',
              border: 'none',
              background: '#342E1E',
              color: '#FFFFFF',
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            Reload application
          </button>
        </div>
      </body>
    </html>
  );
}
