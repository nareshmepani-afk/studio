import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

const PURE_NODE_UNIT_TESTS = [
  'src/test/act1_finalization.test.ts',
  'src/test/admin_bulk_email_batching.test.ts',
  'src/test/admin_email_operations.test.ts',
  'src/test/admin_users_crm.test.ts',
  'src/test/aiWeaver.truthShield.test.ts',
  'src/test/chunkedAudioUpload.chronicles.test.ts',
  'src/test/curriculum_ssot_arch_mw_127.test.ts',
  'src/test/data_integrity_invariants.test.ts',
  'src/test/diaspora_voice_shield.test.ts',
  'src/test/draft_reset.test.ts',
  'src/test/email_config.test.ts',
  'src/test/firestore_security_rules_gifting.test.ts',
  'src/test/gift_vouchers.test.ts',
  'src/test/gift_voucher_self_heal.test.ts',
  'src/test/legal_terms_contracts.test.ts',
  'src/test/milestone_truth.test.ts',
  'src/test/pdf_voucher_generation.test.ts',
  'src/test/production_header_badges.test.ts',
  'src/test/prod_cutover_hardening.test.ts',
  'src/test/public_platform.shield.test.ts',
  'src/test/qa_fixture_seeder.test.ts',
  'src/test/qa_hardware_sanitizer.test.ts',
  'src/test/sensory_highlight.test.ts',
  'src/test/sharing_link_claim.test.ts',
  'src/test/stripe_webhook_e2e_integration.test.ts',
  'src/test/stripe_webhook_gifting.test.ts',
  'src/test/twilio_dispatch.test.ts',
  'src/test/upload_and_stitch_shield.test.ts',
  'src/test/version_proxy.test.ts',
];

const sharedResolve = {
  alias: {
    '@': path.resolve(__dirname, './src'),
  },
};

export default defineConfig({
  plugins: [react()],
  resolve: sharedResolve,
  test: {
    pool: 'forks',
    maxForks: 6,
    minForks: 1,
    testTimeout: 10000,
    hookTimeout: 10000,
    projects: [
      {
        extends: true,
        test: {
          name: 'node-unit',
          environment: 'node',
          globals: true,
          include: PURE_NODE_UNIT_TESTS,
          exclude: ['**/node_modules/**', '**/dist/**', 'src/test/e2e/**', '**/*.e2e.*'],
        },
      },
      {
        extends: true,
        test: {
          name: 'jsdom-ui',
          environment: 'jsdom',
          setupFiles: ['./src/test/setup.ts'],
          globals: true,
          include: [
            'src/test/**/*.{test,spec}.{ts,tsx}',
            'src/components/studio/__tests__/**/*.{test,spec}.{ts,tsx}',
          ],
          exclude: [
            '**/node_modules/**',
            '**/dist/**',
            'src/test/e2e/**',
            '**/*.e2e.*',
            ...PURE_NODE_UNIT_TESTS,
          ],
        },
      },
    ],
  },
});
