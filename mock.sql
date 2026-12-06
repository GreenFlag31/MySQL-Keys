CREATE DATABASE IF NOT EXISTS mysql_extension_test2
    DEFAULT CHARACTER SET = utf8mb4;

CREATE TABLE IF NOT EXISTS mysql_extension_test2.customers (
    id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    city VARCHAR(80)
) ENGINE = InnoDB;

CREATE TABLE IF NOT EXISTS mysql_extension_test2.products (
    id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL,
    price DECIMAL(8, 2) NOT NULL,
    in_stock BOOLEAN NOT NULL DEFAULT TRUE
) ENGINE = InnoDB;

CREATE TABLE IF NOT EXISTS mysql_extension_test2.orders (
    id INT PRIMARY KEY AUTO_INCREMENT,
    customer_id INT NOT NULL,
    product_id INT NOT NULL,
    quantity INT NOT NULL,
    ordered_on DATE NOT NULL,
    notes TEXT,
    FOREIGN KEY (customer_id) REFERENCES mysql_extension_test2.customers(id),
    FOREIGN KEY (product_id) REFERENCES mysql_extension_test2.products(id)
) ENGINE = InnoDB;

INSERT INTO mysql_extension_test2.customers (id, name, email, city) VALUES
    (1, 'Élodie Martin', 'elodie@example.test', 'Liège'),
    (2, 'Nora Diallo', 'nora@example.test', 'Bruxelles'),
    (3, 'Lucas Bernard', 'lucas@example.test', NULL)
ON DUPLICATE KEY UPDATE id = id;

INSERT INTO mysql_extension_test2.products (id, name, price, in_stock) VALUES
    (1, 'Café en grains', 12.50, TRUE),
    (2, 'Tasse en céramique', 8.90, TRUE),
    (3, 'Thé à la menthe', 6.40, FALSE)
ON DUPLICATE KEY UPDATE id = id;

INSERT INTO mysql_extension_test2.orders (id, customer_id, product_id, quantity, ordered_on, notes) VALUES
    (1, 1, 1, 2, '2026-01-12', 'Livraison au bureau'),
    (2, 1, 2, 1, '2026-01-12', NULL),
    (3, 2, 3, 3, '2026-01-15', 'Commande cadeau'),
    (4, 3, 1, 1, '2026-01-16', NULL)
ON DUPLICATE KEY UPDATE id = id;
