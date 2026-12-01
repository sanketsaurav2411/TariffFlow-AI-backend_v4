const { createDemoRequest } = require('../services/demoService');
const { logTrace } = require('../lib/traceLogger');

async function requestDemo(req, res, next) {
  try {
    const { name, email, mobile, company, message } = req.body;

    const demoRequest = createDemoRequest({
      name,
      email,
      mobile,
      company,
      message,
    });

    logTrace({
      stage: 'DEMO_SAVE',
      flow: 'BACKEND -> DEMO',
      reqId: req.requestId,
      message: `Created demo request id=${demoRequest.id}`,
      data: demoRequest,
    });

    return res.status(201).json({
      success: true,
      message: 'Demo request submitted successfully',
      data: demoRequest,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  requestDemo,
};
