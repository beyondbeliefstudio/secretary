import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// Crons run in UTC; each fires at both hours that can be the New York time, and the action checks the hour.
crons.cron("overnight rollover", "0 7,8 * * *", internal.planner.overnight, {}); // 3 a.m. New York
crons.cron("plan the day", "0 10,11 * * *", internal.planner.morning, {}); // 6 a.m. New York

crons.interval("notifications", { minutes: 5 }, internal.notify.tick, {}); // reminders, 7 pm nudge, 10 pm wrap-up

export default crons;
