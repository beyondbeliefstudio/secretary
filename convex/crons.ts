import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// Convex crons run in UTC. Each job fires at both UTC hours that can be its New York time
// (daylight saving or not); the action itself only proceeds at the right local hour.
crons.cron("morning plan", "15 10,11 * * *", internal.planner.morning, {}); // 6:15 a.m. New York, ready for the 6:30 check-in
crons.cron("evening recap", "0 1,2 * * *", internal.evening.evening, {}); // 9:00 p.m. New York

export default crons;
