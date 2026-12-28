CREATE TABLE `plan_marks` (
	`plan_id` text NOT NULL,
	`due` text NOT NULL,
	`movement` text,
	`created_at` text NOT NULL,
	CONSTRAINT `fk_plan_marks_plan_id_plans_id_fk` FOREIGN KEY (`plan_id`) REFERENCES `plans`(`id`),
	CONSTRAINT "plan_marks_due" CHECK(date("due") IS "due")
);
--> statement-breakpoint
CREATE UNIQUE INDEX `plan_marks_movement_unique` ON `plan_marks` (`plan_id`,`due`,`movement`);--> statement-breakpoint
CREATE UNIQUE INDEX `plan_marks_skip_unique` ON `plan_marks` (`plan_id`,`due`) WHERE "plan_marks"."movement" IS NULL;