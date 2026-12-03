CREATE TABLE `snapshot_pending_obligation` (
	`snapshot_id` integer NOT NULL,
	`obligation_id` integer NOT NULL,
	`amount` integer NOT NULL,
	PRIMARY KEY(`snapshot_id`, `obligation_id`),
	FOREIGN KEY (`snapshot_id`) REFERENCES `snapshot`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`obligation_id`) REFERENCES `obligation`(`id`) ON UPDATE no action ON DELETE no action
);
