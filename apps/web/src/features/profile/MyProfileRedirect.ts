import { navigate, type PageFactory } from '../../app/router';
import { getState } from '../../app/store';
import { spinner } from '../../components/ui';

/** /profile → perfil propio (o inicio de sesión). */
const MyProfileRedirect: PageFactory = () => {
  const user = getState().user;
  queueMicrotask(() => navigate(user ? `/u/${user.username}` : '/login?next=/profile', { replace: true }));
  return { el: spinner() };
};

export default MyProfileRedirect;
