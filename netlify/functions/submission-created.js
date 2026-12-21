// Netlify event-triggered function: runs after every verified form submission.
// Netlify Forms has already stored the submission and sent its notifications
// before this runs, so nothing here can block or change that. This only adds
// a copy in Supabase.

const { landscaperRow, leadRow, insertRows } = require('../../lib/forms');

exports.handler = async (event) => {
  try {
    const { payload } = JSON.parse(event.body || '{}');
    const formName = payload && payload.form_name;
    const data = (payload && payload.data) || {};

    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) {
      console.error('submission-created: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not set; skipping');
      return { statusCode: 200, body: 'skipped' };
    }

    if (formName === 'homeowner-waitlist') {
      await insertRows('leads', [leadRow(data)], { url, key });
    } else if (formName === 'landscaper-waitlist') {
      await insertRows('landscapers', [landscaperRow(data)], { url, key });
    } else {
      console.log(`submission-created: ignoring form "${formName}"`);
      return { statusCode: 200, body: 'ignored' };
    }
    console.log(`submission-created: saved ${formName} submission ${payload.id || ''}`);
  } catch (err) {
    // Log and move on: never fail the submission because of the database.
    console.error('submission-created: error', err && err.message ? err.message : err);
  }
  return { statusCode: 200, body: 'ok' };
};
