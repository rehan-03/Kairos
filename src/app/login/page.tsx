import { workspaceOwnerId } from '@/lib/workspace-access';
import LoginForm from './LoginForm';

export const dynamic = 'force-dynamic';

export default function LoginPage() {
  return <LoginForm privateWorkspace={Boolean(workspaceOwnerId())} />;
}
