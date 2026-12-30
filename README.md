# MySQL-Keys

A lightweight MySQL client for VS Code. Switch tenant databases, browse tables, and run SQL from one panel.

[Install from the VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=ManuC.mysql-connection)

- **Single panel.** Move from saved connections to tables, records, and SQL in one VS Code tab.
- **Multi-tenant workflow.** Switch quickly between tenants using the database picker.
- **Keyboard shortcuts.** Navigate between tables, databases, and records without leaving your keyboard.
- **Simple setup.** Connect directly or over SSH, then reopen recent connections from the MySQL sidebar.
- **Clear environment indication.** The environment indicator lets you distinguish between production and testing.
- **ER Diagram** Visualize relations between your tables.
- **Protections.** Set environments to read-only. `UPDATE` and `DELETE` queries without a top-level `WHERE` require confirmation.

![MySQL-Keys table browser with a searchable database picker, starred tenant databases, and keyboard shortcuts](assets/mysql-keys-table-browser.png)

## Get started

Run **MySQL: Open Connection** from the Command Palette, add a connection, and choose a database.

Requires VS Code 1.105 or later and MySQL 5.6.5 or later. No telemetry.

[Contributions are welcome](https://github.com/GreenFlag31/MySQL-Keys/pulls).
