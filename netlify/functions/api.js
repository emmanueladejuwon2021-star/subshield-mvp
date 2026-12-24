const serverless = require("serverless-http");
const app = require("../../api/index");

const handler = serverless(app);

module.exports.handler = async (event, context) => {
  if (context) {
    context.callbackWaitsForEmptyEventLoop = false;
  }
  return handler(event, context);
};
