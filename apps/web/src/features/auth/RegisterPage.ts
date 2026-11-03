import type { PageFactory } from '../../app/router';
import { registerPage } from './AuthPages';

const RegisterPage: PageFactory = (ctx) => registerPage(ctx);
export default RegisterPage;
