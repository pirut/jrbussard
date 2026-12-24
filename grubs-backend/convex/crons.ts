import { cronJobs } from 'convex/server';
import { internal } from './_generated/api';

const crons = cronJobs();
crons.interval('drop expired sessions and old limits', { hours: 1 }, internal.session.sweep, {});
export default crons;
