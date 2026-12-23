/**
 * Links that open the app (D-131): mgp://pass/<code> (or a pass link handed to the app) keeps the
 * pass to accept once the app is ready, then opens the app as usual. Every other link, such as
 * the mgp://auth-callback a Google sign-in returns to, passes through untouched.
 */
import { passCodeFrom } from '@shared/invite/pass';
import { savePendingPass } from '@/lib/access';

export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  try {
    if (/(^|\/)(i|pass)\/|[?&]pass=/.test(path)) {
      const code = passCodeFrom(path);
      if (code) {
        savePendingPass(code);
        return '/';
      }
    }
  } catch {
    // fall through to the link as it came
  }
  return path;
}
