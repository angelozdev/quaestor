CREATE TABLE `titles` (
	`symbol` text PRIMARY KEY,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	CONSTRAINT "titles_symbol" CHECK(length("symbol") BETWEEN 1 AND 12 AND "symbol" NOT GLOB '*[^A-Z0-9.-]*')
);
