import { datasource } from '@prisma/extension-config-datasource';

export default datasource({
  url: process.env.DATABASE_URL,
  provider: 'postgresql',
});