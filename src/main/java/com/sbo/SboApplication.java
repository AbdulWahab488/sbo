package com.sbo;

import com.sbo.Models.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import java.security.SecureRandom;
import java.time.LocalDate;
import java.util.Base64;

@SpringBootApplication
public class SboApplication {
    public static void main(String[] args) { SpringApplication.run(SboApplication.class, args); }
}

/** First-run setup: admin user (no hard-coded password), default settings, optional demo data. */
@Component
class Seeder implements CommandLineRunner {
    final Sales sales; final Users users; final SettingsRepo settings; final Products products; final Categories cats; final Suppliers sups; final Ops ops; final PasswordEncoder pe;
    @Value("${sbo.seed-demo:true}") boolean demo;
    @Value("${SBO_ADMIN_PASSWORD:}") String envPass;

    Seeder(Sales sa, Users u, SettingsRepo s, Products p, Categories c, Suppliers su, Ops o, PasswordEncoder pe) { sales = sa; users = u; settings = s; products = p; cats = c; sups = su; ops = o; this.pe = pe; }

    public void run(String... args) {
        if (users.count() == 0) {
            String pass = envPass.isBlank() ? randomPassword() : envPass;
            var a = new AppUser(); a.username = "admin"; a.hash = pe.encode(pass); users.save(a);
            if (envPass.isBlank()) System.out.println("\n=== FIRST RUN: admin login -> username: admin  password: " + pass + "  (shown once, save it) ===\n");
        }
        if (settings.count() == 0) { var s = new Setting(); s.name = "SBO Demo Store"; s.address = "Hyderabad, Sindh"; s.currency = "Rs"; s.tax = 0; s.min = 10; settings.save(s); }
        if (demo && products.count() == 0) {
            var c = new Category[3]; var su = new Supplier[3]; String[] cn = {"Electronics", "Groceries", "Stationery"}, sn = {"Karachi Traders", "Indus Wholesale", "Sindh Supplies"};
            for (int i = 0; i < 3; i++) { c[i] = new Category(); c[i].name = cn[i]; cats.save(c[i]); su[i] = new Supplier(); su[i].name = sn[i]; su[i].phone = "0300-000000" + i; su[i].email = ""; sups.save(su[i]); }
            Object[][] d = {
                {"EL-001", "Wireless Mouse", 0, 0, 1125, 1500, 42, 10, 0}, {"EL-002", "USB-C Charger 25W", 0, 0, 1650, 2200, 8, 12, 0},
                {"EL-003", "Bluetooth Speaker", 0, 2, 4350, 5800, 15, 5, 0}, {"GR-001", "Basmati Rice 5kg", 1, 1, 1575, 2100, 60, 20, 120},
                {"GR-002", "Cooking Oil 1L", 1, 1, 390, 520, 0, 15, 20}, {"GR-003", "Green Tea Box", 1, 0, 490, 650, 34, 10, -3},
                {"ST-001", "A4 Paper Ream", 2, 2, 940, 1250, 5, 10, 0}, {"ST-002", "Gel Pens Pack", 2, 1, 285, 380, 90, 25, 0}};
            int n = 1;
            for (var r : d) {
                var p = new Product(); p.sku = (String) r[0]; p.name = (String) r[1]; p.categoryId = c[(int) r[2]].id; p.supplierId = su[(int) r[3]].id;
                p.cost = (int) r[4]; p.price = (int) r[5]; p.stock = (int) r[6]; p.min = (int) r[7]; p.unit = "pcs"; p.barcode = "89640000" + (100 + n++);
                p.expiry = (int) r[8] == 0 ? "" : LocalDate.now().plusDays((int) r[8]).toString(); ops.createProduct(p);
            }
        }
        if (demo && sales.count() == 0 && products.count() > 0) demoSales();
    }

    void demoSales() {
        var rnd = new java.util.Random(7); var ps = products.findAll(); String[] names = {"Walk-in customer", "Ahmed Stores", "Noor Traders", "Hina Boutique"};
        for (int d = 13; d >= 0; d--) for (int k = 0, n = 1 + rnd.nextInt(3); k < n; k++) {
            var s = new Sale(); s.no = "TMP"; s.date = LocalDate.now().minusDays(d).toString(); s.customer = names[rnd.nextInt(4)]; s.paid = true;
            for (int j = 0, m = 1 + rnd.nextInt(2); j < m; j++) {
                var p = ps.get(rnd.nextInt(ps.size())); var i = new LineItem(); i.pid = p.id; i.name = p.name; i.qty = 1 + rnd.nextInt(3); i.price = p.price; s.items.add(i); s.sub += i.qty * i.price;
            }
            s.total = s.sub; var saved = sales.save(s); saved.no = String.format("INV-%04d", saved.id); sales.save(saved);
        }
    }

    static String randomPassword() { byte[] b = new byte[12]; new SecureRandom().nextBytes(b); return Base64.getUrlEncoder().withoutPadding().encodeToString(b); }
}
