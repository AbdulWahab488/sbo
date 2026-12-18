package com.sbo;

import jakarta.persistence.*;
import jakarta.validation.constraints.*;
import java.util.*;

/** All database entities. Field names match the JSON the frontend expects. */
public class Models {
    @MappedSuperclass
    public static class Base { @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id; }

    @Entity public static class Category extends Base { @NotBlank @Size(max = 100) public String name; }

    @Entity public static class Supplier extends Base {
        @NotBlank @Size(max = 100) public String name;
        @Size(max = 30) public String phone;
        @Email @Size(max = 100) public String email;
    }

    @Entity @Table(indexes = @Index(name = "ix_product_sku", columnList = "sku")) public static class Product extends Base {
        @NotBlank @Size(max = 40) public String sku;
        @NotBlank @Size(max = 120) public String name;
        @NotNull public Long categoryId;
        @NotNull public Long supplierId;
        @PositiveOrZero public double cost;
        @PositiveOrZero public double price;
        @Size(max = 20) public String unit;
        @Size(max = 40) public String barcode;
        @Pattern(regexp = "^$|^\\d{4}-\\d{2}-\\d{2}$") public String expiry;
        @Column(length = 200000) @Size(max = 200000) public String image;
        @PositiveOrZero public int stock;
        @Column(name = "min_stock") @PositiveOrZero public int min;
    }

    @Embeddable public static class LineItem { public Long pid; public String name; public int qty; public double price; }

    @Entity @Table(indexes = @Index(name = "ix_sale_no", columnList = "ref_no")) public static class Sale extends Base {
        @Column(name = "ref_no") public String no;
        @Column(name = "txn_date") public String date;
        public String customer;
        @ElementCollection(fetch = FetchType.EAGER) @CollectionTable(name = "sale_items") public List<LineItem> items = new ArrayList<>();
        public double sub, discount, tax, total;
        public boolean paid;
    }

    @Entity public static class Purchase extends Base {
        @Column(name = "ref_no") public String no;
        @Column(name = "txn_date") public String date;
        public String supplier;
        @ElementCollection(fetch = FetchType.EAGER) @CollectionTable(name = "purchase_items") public List<LineItem> items = new ArrayList<>();
        public double total;
        public String status, receivedOn;
    }

    @Entity @Table(indexes = @Index(name = "ix_movement_pid", columnList = "pid")) public static class Movement extends Base {
        @Column(name = "txn_date") public String date;
        public Long pid;
        @Column(name = "kind") public String type;
        public int qty;
        public String ref;
    }

    @Entity public static class SaleReturn extends Base {
        @Column(name = "ref_no") public String no;
        @Column(name = "txn_date") public String date;
        public String saleNo, name;
        public Long pid;
        public int qty;
        public double amount;
    }

    @Entity public static class Setting {
        @Id public Long id = 1L;
        @NotBlank @Size(max = 100) public String name;
        @Size(max = 200) public String address;
        @NotBlank @Size(max = 5) public String currency;
        @Min(0) @Max(100) public double tax;
        @Column(name = "min_stock") @PositiveOrZero public int min;
    }

    @Entity public static class AppUser extends Base { @Column(unique = true) public String username; public String hash; }
}
