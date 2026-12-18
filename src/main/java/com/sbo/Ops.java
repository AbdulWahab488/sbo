package com.sbo;

import com.sbo.Models.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDate;
import java.util.*;

/** Business rules. Every method is one database transaction, so stock and records never get out of step. */
@Service
@Transactional
class Ops {
    final Products products; final Sales sales; final Purchases purchases; final Movements movements; final Returns returns; final Suppliers suppliers; final SettingsRepo settings;

    Ops(Products p, Sales s, Purchases pu, Movements m, Returns r, Suppliers su, SettingsRepo st) { products = p; sales = s; purchases = pu; movements = m; returns = r; suppliers = su; settings = st; }

    static IllegalArgumentException bad(String m) { return new IllegalArgumentException(m); }
    static String today() { return LocalDate.now().toString(); }
    static String clean(String s, String d) { s = s == null ? "" : s.strip(); return s.isEmpty() ? d : s; }

    public void move(Product p, String kind, int qty, String ref) {
        if (!kind.equals("in") && !kind.equals("out")) throw bad("Type must be 'in' or 'out'.");
        if (qty < 1) throw bad("Quantity must be 1 or more.");
        if (kind.equals("out") && qty > p.stock) throw bad("Not enough stock for " + p.name + ". Only " + p.stock + " left.");
        p.stock += kind.equals("in") ? qty : -qty;
        products.save(p);
        var m = new Movement(); m.date = today(); m.pid = p.id; m.type = kind; m.qty = qty; m.ref = ref; movements.save(m);
    }

    public Product createProduct(Product e) {
        int opening = e.stock; e.stock = 0;
        var p = products.save(e);
        if (opening > 0) move(p, "in", opening, "OPENING");
        return p;
    }

    public void adjust(Dto.AdjustReq r) {
        move(products.findById(r.pid()).orElseThrow(() -> bad("Product not found.")), r.type(), r.qty(), r.ref().strip());
    }

    List<LineItem> items(List<Dto.Line> lines, boolean sale) {
        var out = new ArrayList<LineItem>();
        for (var l : lines) {
            var p = products.findById(l.pid()).orElseThrow(() -> bad("Product not found."));
            var i = new LineItem(); i.pid = p.id; i.name = p.name; i.qty = l.qty(); i.price = sale ? p.price : p.cost; out.add(i);
        }
        return out;
    }

    public Sale sale(Dto.SaleReq r) {
        var items = items(r.lines(), true);
        var need = new HashMap<Long, Integer>();
        items.forEach(i -> need.merge(i.pid, i.qty, Integer::sum));
        need.forEach((id, q) -> { var p = products.findById(id).orElseThrow(); if (q > p.stock) throw bad("Not enough stock for " + p.name + ". Only " + p.stock + " left."); });
        double sub = items.stream().mapToDouble(i -> i.qty * i.price).sum(), disc = Math.min(sub, r.discount());
        double tax = Math.round((sub - disc) * settings.findById(1L).orElseThrow().tax / 100);
        var s = new Sale(); s.no = "TMP"; s.date = today(); s.customer = clean(r.customer(), "Walk-in customer"); s.items = items;
        s.sub = sub; s.discount = disc; s.tax = tax; s.total = sub - disc + tax; s.paid = r.paid();
        var saved = sales.save(s); saved.no = String.format("INV-%04d", saved.id);
        items.forEach(i -> move(products.findById(i.pid).orElseThrow(), "out", i.qty, saved.no));
        return saved;
    }

    public Sale markPaid(Long id) { var s = sales.findById(id).orElseThrow(); s.paid = true; return s; }

    public Purchase purchase(Dto.PurchaseReq r) {
        var sup = suppliers.findByName(r.supplier()).orElseThrow(() -> bad("Choose a supplier from the list."));
        var items = items(r.lines(), false);
        var p = new Purchase(); p.no = "TMP"; p.date = today(); p.supplier = sup.name; p.items = items; p.status = "Ordered";
        p.total = items.stream().mapToDouble(i -> i.qty * i.price).sum();
        var saved = purchases.save(p); saved.no = String.format("PO-%04d", saved.id);
        return saved;
    }

    public void receive(Long id) {
        var p = purchases.findById(id).orElseThrow();
        if (!"Ordered".equals(p.status)) throw bad("This order is already " + p.status.toLowerCase() + ".");
        for (var i : p.items) move(products.findById(i.pid).orElseThrow(() -> bad("A product in this order no longer exists.")), "in", i.qty, p.no);
        p.status = "Received"; p.receivedOn = today();
    }

    public void cancel(Long id) {
        var p = purchases.findById(id).orElseThrow();
        if (!"Ordered".equals(p.status)) throw bad("Only open orders can be cancelled.");
        p.status = "Cancelled";
    }

    public SaleReturn giveBack(Dto.ReturnReq r) {
        var s = sales.findByNo(r.no().strip().toUpperCase()).orElseThrow(() -> bad("Invoice not found."));
        var it = s.items.stream().filter(i -> i.pid.equals(r.pid())).findFirst().orElseThrow(() -> bad("That product is not on this invoice."));
        int done = returns.findBySaleNoAndPid(s.no, r.pid()).stream().mapToInt(x -> x.qty).sum();
        if (r.qty() + done > it.qty) throw bad("You can return up to " + (it.qty - done) + " of " + it.name + ".");
        var x = new SaleReturn(); x.no = "TMP"; x.date = today(); x.saleNo = s.no; x.pid = it.pid; x.name = it.name; x.qty = r.qty(); x.amount = r.qty() * it.price;
        var saved = returns.save(x); saved.no = String.format("RET-%04d", saved.id);
        move(products.findById(it.pid).orElseThrow(), "in", r.qty(), saved.no);
        return saved;
    }
}
