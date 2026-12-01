import type { MetadataRoute } from 'next';
import { isStagingProject, resolveProjectId } from '@/config/environment';

const PUBLIC_ALLOW_PATHS = [
  '/',
  '/how-it-works',
  '/pricing',
  '/gift',
  '/contact',
  '/legal/',
  '/cinema',
  '/login',
  '/register',
];

const PRIVATE_DISALLOW_PATHS = [
  '/dashboard',
  '/studio',
  '/admin',
  '/settings',
  '/create',
  '/review',
  '/requests',
  '/dev',
  '/api/',
  '/add-memory',
  '/remote',
  '/director',
  '/interviewer',
  '/share',
  '/unboxing',
  '/staging-lock',
  '/archive',
  '/forgot-password',
  '/auth/',
  '/cinema/tv',
];

const AI_SEARCH_USER_AGENTS = [
  'OAI-SearchBot',
  'ChatGPT-User',
  'PerplexityBot',
  'Claude-SearchBot',
  'GPTBot',
  'ClaudeBot',
  'Google-Extended',
];

export default function robots(): MetadataRoute.Robots {
  if (isStagingProject(resolveProjectId())) {
    return {
      rules: [
        {
          userAgent: '*',
          disallow: '/',
        },
      ],
    };
  }

  return {
    rules: [
      {
        userAgent: '*',
        allow: PUBLIC_ALLOW_PATHS,
        disallow: PRIVATE_DISALLOW_PATHS,
      },
      ...AI_SEARCH_USER_AGENTS.map((agent) => ({
        userAgent: agent,
        allow: PUBLIC_ALLOW_PATHS,
        disallow: PRIVATE_DISALLOW_PATHS,
      })),
    ],
    sitemap: 'https://memoryweaver.studio/sitemap.xml',
  };
}
