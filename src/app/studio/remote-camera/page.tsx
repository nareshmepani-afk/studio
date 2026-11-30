'use client';

import dynamic from 'next/dynamic';

const RemoteCameraPage = dynamic(
  () => import('@/components/studio/RemoteCameraView').then((mod) => mod.RemoteCameraView),
  { ssr: false }
);

export default RemoteCameraPage;
