package com.sbo;

import com.sbo.Models.*;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.*;

interface Products extends JpaRepository<Product, Long> {
    Optional<Product> findBySkuIgnoreCase(String sku);
    boolean existsByCategoryId(Long id);
    boolean existsBySupplierId(Long id);
}
interface Categories extends JpaRepository<Category, Long> {}
interface Suppliers extends JpaRepository<Supplier, Long> { Optional<Supplier> findByName(String name); }
interface Sales extends JpaRepository<Sale, Long> { Optional<Sale> findByNo(String no); }
interface Purchases extends JpaRepository<Purchase, Long> {}
interface Movements extends JpaRepository<Movement, Long> { List<Movement> findAllByOrderByIdDesc(); boolean existsByPid(Long pid); }
interface Returns extends JpaRepository<SaleReturn, Long> { List<SaleReturn> findBySaleNoAndPid(String saleNo, Long pid); }
interface SettingsRepo extends JpaRepository<Setting, Long> {}
interface Users extends JpaRepository<AppUser, Long> { Optional<AppUser> findByUsername(String username); }
