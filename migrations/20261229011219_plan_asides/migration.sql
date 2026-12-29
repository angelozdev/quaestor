CREATE TABLE `plan_asides` (
	`seq` integer PRIMARY KEY,
	`plan_id` text NOT NULL,
	`amount` integer NOT NULL,
	`created_at` text NOT NULL,
	CONSTRAINT `fk_plan_asides_plan_id_plans_id_fk` FOREIGN KEY (`plan_id`) REFERENCES `plans`(`id`),
	CONSTRAINT "plan_asides_amount" CHECK("amount" <> 0)
);
