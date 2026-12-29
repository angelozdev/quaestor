INSERT INTO `accounts` (`id`, `emoji`, `name`, `type`, `currency`, `opening_amount`, `opening_date`, `created_at`, `updated_at`) VALUES
	('a001', '👛', 'Wallet', 'cash', 'USD', 500000, '2026-01-05', '2026-01-05T10:00:00.000Z', '2026-01-05T10:00:00.000Z');
--> statement-breakpoint
INSERT INTO `categories` (`id`, `emoji`, `name`, `archived`, `created_at`, `updated_at`, `group_id`) VALUES
	('c001', '🏠', 'Rent', 0, '2026-01-05T10:00:00.000Z', '2026-01-05T10:00:00.000Z', 'y6v7');
--> statement-breakpoint
INSERT INTO `movements` (`id`, `account_id`, `date`, `payee`, `amount`, `category_id`, `created_at`, `updated_at`) VALUES
	('m001', 'a001', '2027-01-05', 'Acme Homes', -50000, 'c001', '2027-01-05T10:00:00.000Z', '2027-01-05T10:00:00.000Z');
--> statement-breakpoint
INSERT INTO `plans` (`id`, `kind`, `name`, `amount`, `currency`, `varies`, `automatic`, `aside`, `every`, `day`, `first`, `notice`, `note`, `created_at`, `updated_at`, `ended_at`) VALUES
	('p001', 'charge', 'Rent', 50000, 'USD', 1, 0, 1, 1, 31, '2027-01-05', 3, 'shows as ACME', '2026-12-01T10:00:00.000Z', '2026-12-02T10:00:00.000Z', NULL),
	('p002', 'charge', 'Gym', 3000, 'USD', 0, 1, 0, 3, 10, '2027-01-10', NULL, NULL, '2026-12-01T10:00:00.000Z', '2026-12-03T10:00:00.000Z', '2026-12-03T10:00:00.000Z');
--> statement-breakpoint
INSERT INTO `plan_marks` (`plan_id`, `due`, `movement`, `created_at`) VALUES
	('p001', '2027-01-05', 'm001', '2027-01-05T11:00:00.000Z'),
	('p001', '2027-02-28', NULL, '2027-01-06T10:00:00.000Z');
--> statement-breakpoint
INSERT INTO `plan_asides` (`plan_id`, `amount`, `created_at`) VALUES
	('p001', 70000, '2027-01-04T10:00:00.000Z');
