-- task 202606100327-cody-routine-scheduler 回滚：删例程相关表。
-- 注意：仅在彻底废弃功能时执行；常规回滚只需停 routine-scheduler worker（存量数据无损）。
DROP TABLE IF EXISTS routine_runs;
DROP TABLE IF EXISTS routines;
