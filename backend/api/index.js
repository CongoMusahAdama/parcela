/**
 * Vercel entry point. Every request is routed here (see vercel.json); the
 * Nest app is built once per warm instance and reused between requests.
 * It loads the compiled output in dist/, produced by `npm run build`.
 */
const { createApp } = require('../dist/app-factory');

let handlerPromise;

function getHandler() {
  if (!handlerPromise) {
    handlerPromise = createApp()
      .then(async (app) => {
        await app.init();
        return app.getHttpAdapter().getInstance();
      })
      .catch((error) => {
        handlerPromise = undefined; // let the next request retry a failed start
        throw error;
      });
  }
  return handlerPromise;
}

module.exports = async (req, res) => {
  const handler = await getHandler();
  return handler(req, res);
};
