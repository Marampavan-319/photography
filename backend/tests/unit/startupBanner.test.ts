import { describe, expect, it } from 'vitest';
import { formatStartupBanner } from '../../src/server';

describe('Startup banner formatting', () => {
  it('renders localhost URLs when bound to 0.0.0.0', () => {
    const banner = formatStartupBanner({
      host: '0.0.0.0',
      port: 4000,
      apiPrefix: '/api/v1',
      nodeEnv: 'development',
    });

    expect(banner).toContain('✓ Mindful Photography Backend is ready!');
    expect(banner).toContain('Local:        http://localhost:4000');
    expect(banner).toContain('Health Check: http://localhost:4000/api/v1/health');
    expect(banner).toContain('API Base URL: http://localhost:4000/api/v1');
    expect(banner).toContain('Server:       Running');
    expect(banner).toContain('Environment:  development');
    expect(banner).toContain('Port:         4000');
  });

  it('preserves explicit host when not bound to wildcard address', () => {
    const banner = formatStartupBanner({
      host: '127.0.0.1',
      port: 5050,
      apiPrefix: '/api/v1',
      nodeEnv: 'production',
    });

    expect(banner).toContain('Local:        http://127.0.0.1:5050');
    expect(banner).toContain('Health Check: http://127.0.0.1:5050/api/v1/health');
    expect(banner).toContain('Environment:  production');
    expect(banner).toContain('Port:         5050');
  });
});
