package com.sbo;

import com.sbo.Models.*;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import static com.sbo.Ops.bad;

/** Generic list / create / update / delete used by categories, suppliers and products. */
abstract class Crud<T extends Base> {
    abstract JpaRepository<T, Long> repo();
    void check(T e) {}
    void beforeUpdate(Long id, T e) {}
    void beforeDelete(Long id) {}
    T saveNew(T e) { return repo().save(e); }

    @GetMapping public List<T> all() { return repo().findAll(Sort.by("id")); }
    @PostMapping public T create(@Valid @RequestBody T e) { e.id = null; check(e); return saveNew(e); }
    @PutMapping("/{id}") public T update(@PathVariable Long id, @Valid @RequestBody T e) {
        if (!repo().existsById(id)) throw new NoSuchElementException();
        e.id = id; beforeUpdate(id, e); check(e); return repo().save(e);
    }
    @DeleteMapping("/{id}") public void delete(@PathVariable Long id) { beforeDelete(id); repo().deleteById(id); }
}

@RestController @RequestMapping("/api/categories")
class CategoryApi extends Crud<Category> {
    final Categories r; final Products p;
    CategoryApi(Categories r, Products p) { this.r = r; this.p = p; }
    JpaRepository<Category, Long> repo() { return r; }
    void beforeDelete(Long id) { if (p.existsByCategoryId(id)) throw bad("Move or delete the products in this category first."); }
}

@RestController @RequestMapping("/api/suppliers")
class SupplierApi extends Crud<Supplier> {
    final Suppliers r; final Products p;
    SupplierApi(Suppliers r, Products p) { this.r = r; this.p = p; }
    JpaRepository<Supplier, Long> repo() { return r; }
    void beforeDelete(Long id) { if (p.existsBySupplierId(id)) throw bad("This supplier still has products. Change their supplier first."); }
}

@RestController @RequestMapping("/api/products")
class ProductApi extends Crud<Product> {
    final Products r; final Categories c; final Suppliers s; final Movements m; final Ops ops;
    ProductApi(Products r, Categories c, Suppliers s, Movements m, Ops ops) { this.r = r; this.c = c; this.s = s; this.m = m; this.ops = ops; }
    JpaRepository<Product, Long> repo() { return r; }
    void check(Product e) {
        e.sku = e.sku.strip();
        if (r.findBySkuIgnoreCase(e.sku).filter(x -> !x.id.equals(e.id)).isPresent()) throw bad("SKU " + e.sku + " already exists.");
        if (!c.existsById(e.categoryId)) throw bad("Category not found.");
        if (!s.existsById(e.supplierId)) throw bad("Supplier not found.");
        if (e.image != null && !e.image.isEmpty() && !e.image.matches("^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$")) throw bad("Image must be a JPEG, PNG or WebP file.");
    }
    // Stock is never edited here. It only changes through sales, purchases, returns, adjustments and stock take.
    void beforeUpdate(Long id, Product e) { e.stock = r.findById(id).orElseThrow().stock; }
    Product saveNew(Product e) { return ops.createProduct(e); }
    void beforeDelete(Long id) { if (m.existsByPid(id)) throw bad("This product has stock history and cannot be deleted."); }
}

@RestController @RequestMapping("/api")
class OpsApi {
    final Ops o; final Sales sales; final Purchases purchases; final Movements movements; final Returns returns; final SettingsRepo settings;
    OpsApi(Ops o, Sales s, Purchases p, Movements m, Returns r, SettingsRepo st) { this.o = o; sales = s; purchases = p; movements = m; returns = r; settings = st; }

    @GetMapping("/sales") public List<Sale> sales() { return sales.findAll(Sort.by("id")); }
    @PostMapping("/sales") public Sale sale(@Valid @RequestBody Dto.SaleReq r) { return o.sale(r); }
    @PatchMapping("/sales/{id}/paid") public Sale paid(@PathVariable Long id) { return o.markPaid(id); }

    @GetMapping("/purchases") public List<Purchase> purchases() { return purchases.findAll(Sort.by("id")); }
    @PostMapping("/purchases") public Purchase purchase(@Valid @RequestBody Dto.PurchaseReq r) { return o.purchase(r); }
    @PatchMapping("/purchases/{id}/receive") public void receive(@PathVariable Long id) { o.receive(id); }
    @PatchMapping("/purchases/{id}/cancel") public void cancel(@PathVariable Long id) { o.cancel(id); }

    @GetMapping("/movements") public List<Movement> movements() { return movements.findAllByOrderByIdDesc(); }
    @PostMapping("/stock/adjust") public void adjust(@Valid @RequestBody Dto.AdjustReq r) { o.adjust(r); }

    @GetMapping("/returns") public List<SaleReturn> returns() { return returns.findAll(Sort.by("id")); }
    @PostMapping("/returns") public SaleReturn giveBack(@Valid @RequestBody Dto.ReturnReq r) { return o.giveBack(r); }

    @GetMapping("/settings") public Setting settings() { return settings.findById(1L).orElseThrow(); }
    @PutMapping("/settings") public Setting saveSettings(@Valid @RequestBody Setting s) { s.id = 1L; return settings.save(s); }
}

@RestController @RequestMapping("/api/auth")
class AuthApi {
    final AuthenticationManager am;
    final HttpSessionSecurityContextRepository repo = new HttpSessionSecurityContextRepository();
    final Map<String, long[]> fails = new ConcurrentHashMap<>(); // ip -> {failed attempts, first failure time}
    AuthApi(AuthenticationManager am) { this.am = am; }

    @PostMapping("/login")
    public Map<String, String> login(@Valid @RequestBody Dto.LoginReq r, HttpServletRequest req, HttpServletResponse res) {
        String ip = req.getRemoteAddr(); long now = System.currentTimeMillis(); long[] f = fails.get(ip);
        if (f != null && now - f[1] > 900_000) { fails.remove(ip); f = null; }
        if (f != null && f[0] >= 5) throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Too many attempts. Try again in 15 minutes.");
        Authentication a;
        try { a = am.authenticate(UsernamePasswordAuthenticationToken.unauthenticated(r.username().strip(), r.password())); }
        catch (AuthenticationException e) {
            fails.merge(ip, new long[]{1, now}, (old, n) -> { old[0]++; return old; });
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Wrong username or password.");
        }
        fails.remove(ip);
        if (req.getSession(false) != null) req.changeSessionId(); // stops session fixation
        var ctx = SecurityContextHolder.createEmptyContext(); ctx.setAuthentication(a);
        repo.saveContext(ctx, req, res);
        return Map.of("username", a.getName());
    }

    @GetMapping("/me") public Map<String, String> me(Authentication a) { return Map.of("username", a.getName()); }

    @PostMapping("/logout") public void logout(HttpServletRequest req) {
        var s = req.getSession(false); if (s != null) s.invalidate();
        SecurityContextHolder.clearContext();
    }
}

/** Every error leaves as {"message": "..."}; stack traces and internals are never sent to the browser. */
@RestControllerAdvice
class Errors {
    static final Logger log = LoggerFactory.getLogger(Errors.class);
    static ResponseEntity<Map<String, String>> msg(HttpStatus s, String m) { return ResponseEntity.status(s).body(Map.of("message", m)); }

    @ExceptionHandler(IllegalArgumentException.class) ResponseEntity<Map<String, String>> bad(IllegalArgumentException e) { return msg(HttpStatus.BAD_REQUEST, e.getMessage()); }
    @ExceptionHandler(MethodArgumentNotValidException.class) ResponseEntity<Map<String, String>> invalid(MethodArgumentNotValidException e) {
        var f = e.getBindingResult().getFieldErrors().stream().findFirst();
        return msg(HttpStatus.BAD_REQUEST, f.map(x -> x.getField() + " " + x.getDefaultMessage()).orElse("Invalid data."));
    }
    @ExceptionHandler(HttpMessageNotReadableException.class) ResponseEntity<Map<String, String>> unreadable(HttpMessageNotReadableException e) { return msg(HttpStatus.BAD_REQUEST, "Invalid request body."); }
    @ExceptionHandler(DataIntegrityViolationException.class) ResponseEntity<Map<String, String>> integrity(DataIntegrityViolationException e) { return msg(HttpStatus.BAD_REQUEST, "Could not save: duplicate or invalid data."); }
    @ExceptionHandler(NoSuchElementException.class) ResponseEntity<Map<String, String>> missing(NoSuchElementException e) { return msg(HttpStatus.NOT_FOUND, "Not found."); }
    @ExceptionHandler(ResponseStatusException.class) ResponseEntity<Map<String, String>> status(ResponseStatusException e) { return msg(HttpStatus.valueOf(e.getStatusCode().value()), e.getReason()); }
    @ExceptionHandler(Exception.class) ResponseEntity<Map<String, String>> other(Exception e) {
        if (e instanceof ErrorResponse er) return msg(HttpStatus.valueOf(er.getStatusCode().value()), "Request not allowed.");
        log.error("Unexpected error", e); return msg(HttpStatus.INTERNAL_SERVER_ERROR, "Something went wrong.");
    }
}
