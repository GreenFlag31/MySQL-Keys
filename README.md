# MySQL-Keys

A lightweight MySQL client for Visual Studio Code.

MySQL 5.5.3 or higher is required.

- VS Code Secret Storage holds saved connection profiles and passwords.
- The PROD environment starts in read-only mode.
- Custom record queries must be usable as a single `SELECT` subquery. Editing a record requires an InnoDB table and all primary key columns in the result.
