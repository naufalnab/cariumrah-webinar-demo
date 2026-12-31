import { IdentityPoolClient, JWT } from 'google-auth-library';
import { getVercelOidcToken } from '@vercel/oidc';

const scopes = ['https://www.googleapis.com/auth/spreadsheets'];
const validAudience = /^\/\/iam\.googleapis\.com\/projects\/\d+\/locations\/global\/workloadIdentityPools\/[a-z0-9-]+\/providers\/[a-z0-9-]+$/;

const productionAccount = 'webinar-production@cari-umrah-webinar.iam.gserviceaccount.com';
const productionAudience = '//iam.googleapis.com/projects/345770133263/locations/global/workloadIdentityPools/vercel-webinar-production/providers/vercel-production';

export function sheetsAuthConfigured(env = process.env) {
  const mode = env.GOOGLE_AUTH_MODE ?? 'jwt';
  if (!env.GOOGLE_SERVICE_ACCOUNT_EMAIL) return false;
  if (mode === 'jwt') return Boolean(env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY);
  if (mode === 'wif' && env.VERCEL_ENV === 'production') {
    return env.GOOGLE_SERVICE_ACCOUNT_EMAIL === productionAccount &&
      env.GOOGLE_WIF_AUDIENCE === productionAudience;
  }
  if (mode === 'wif') return env.VERCEL_ENV === 'preview' &&
    env.GOOGLE_SERVICE_ACCOUNT_EMAIL !== productionAccount &&
    env.GOOGLE_WIF_AUDIENCE !== productionAudience &&
    validAudience.test(env.GOOGLE_WIF_AUDIENCE ?? '');
  return false;
}

export function createSheetsAuth(env = process.env, tokenSupplier = getVercelOidcToken) {
  const mode = env.GOOGLE_AUTH_MODE ?? 'jwt';
  if (mode === 'wif') {
    if (!sheetsAuthConfigured(env)) throw new Error('SHEETS_AUTH_UNAVAILABLE');
    return new IdentityPoolClient({
      audience: env.GOOGLE_WIF_AUDIENCE,
      subject_token_type: 'urn:ietf:params:oauth:token-type:jwt',
      token_url: 'https://sts.googleapis.com/v1/token',
      service_account_impersonation_url: 'https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/' +
        encodeURIComponent(env.GOOGLE_SERVICE_ACCOUNT_EMAIL) + ':generateAccessToken',
      subject_token_supplier: { getSubjectToken: () => tokenSupplier() },
      scopes,
    });
  }
  if (mode !== 'jwt') throw new Error('SHEETS_AUTH_UNAVAILABLE');
  return new JWT({
    email: env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
    key: env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.replace(/\\n/g, '\n'),
    scopes,
  });
}
