# Changelog

## 0.4.1

- Rank exact table name matches first, followed by names that start with the search term and then names that contain it elsewhere.

## 0.4.0

- Connect to, edit, or delete a recent connection from its context menu in the MySQL sidebar.
- Shortcuts added and uniformized.
- Browse tables in the ER diagram with shortcuts.
- Front-end uniformization.

## 0.3.0

- Import saved MySQL connections from Database Client (`cweijan.vscode-mysql-client2`). Preview the profiles and choose which ones to import.
- Create databases and tables from the table browser. Use the table menu to inspect columns, indexes, and foreign keys, or to delete a table or view after confirmation.
- Open an entity-relationship diagram in a separate tab. Click a table to inspect its foreign keys and relationship cardinalities.
- Refresh saved connections, the table browser, record results, and the ER diagram with `F4`. Each screen shows when it was last refreshed.
- Run `UPDATE` and `DELETE` from the records SQL editor in writable environments. Queries without a top-level `WHERE` require confirmation. Refresh and pagination only rerun read queries.
- Restrict grid edits and deletions to results drawn solely from the current InnoDB table that include all primary key columns under their original names.
- Show environment badges in dialogs and require confirmation before deleting a saved connection.

## 0.2.0

- Reopen up to three recent connections from the MySQL sidebar, with environment labels and colors.
- Star databases in the picker or toggle favorites with `Alt+Enter`. Favorites appear first and are saved per connection profile.
- Show the total number of tables and query duration in the table browser, and display keyboard shortcuts for navigating the database picker and table list.
- Check the current environment's read-only setting before editing records, including after the setting changes in another tab.
- Clarify that MySQL 5.6.5 or later is required.

## 0.1.0

Initial release.

- Manage MySQL connections and organize them by environment.
- Connect directly to MySQL or through an SSH tunnel.
- Browse databases and tables with keyboard shortcuts and open connections in separate tabs.
- Preview, filter, add, edit, and delete records, with SQL syntax highlighting and completion in the filter editor.
