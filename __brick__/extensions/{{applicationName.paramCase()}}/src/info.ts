import { defineEndpoint } from '@directus/extensions-sdk';

/** An example endpoint: `GET /{{applicationName.paramCase()}}` says which environment answers. */
export default defineEndpoint((router, { env }) => {
  router.get('/', (_request, response) => {
    response.json({ status: 'ok', environment: env['DEVMY_ENV'] ?? 'development' });
  });
});
