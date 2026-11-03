import type { PageFactory } from '../../app/router';
import { loginPage } from './AuthPages';

const LoginPage: PageFactory = (ctx) => loginPage(ctx);
export default LoginPage;
