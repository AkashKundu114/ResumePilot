import { ImageResponse } from 'next/og';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#10131a',
          color: '#e7e9ee',
          fontFamily: 'sans-serif',
        }}
      >
        <div
          style={{
            width: 160,
            height: 160,
            borderRadius: '50%',
            border: '10px solid #262b38',
            borderTopColor: '#5fd4c8',
            borderRightColor: '#5fd4c8',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 40,
          }}
        >
          <span style={{ fontSize: 44, fontWeight: 700, color: '#5fd4c8' }}>82%</span>
        </div>
        <div style={{ fontSize: 56, fontWeight: 600, letterSpacing: -1 }}>ResumePilot</div>
        <div style={{ fontSize: 26, color: '#8891a3', marginTop: 16 }}>
          Optimize your resume for any job in minutes
        </div>
      </div>
    ),
    { ...size }
  );
}
