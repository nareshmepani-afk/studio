import type { Metadata } from 'next';
import { isStagingProject, resolveProjectId } from '@/config/environment';
import { LegalLayoutContent } from './LegalLayoutContent';

export async function generateMetadata(): Promise<Metadata> {
  const isStaging = isStagingProject(resolveProjectId());
  return {
    robots: isStaging ? { index: false, follow: false } : { index: true, follow: true },
  };
}

export default function LegalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <LegalLayoutContent>{children}</LegalLayoutContent>;
}
