package com.sbo;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;

/** Request bodies. Prices are never accepted from the client; the server reads them from the database. */
public class Dto {
    public record Line(@NotNull Long pid, @Min(1) @Max(1000000) int qty) {}
    public record SaleReq(@Size(max = 100) String customer, @NotEmpty @Size(max = 100) List<@Valid Line> lines, @PositiveOrZero double discount, boolean paid) {}
    public record PurchaseReq(@NotBlank String supplier, @NotEmpty @Size(max = 100) List<@Valid Line> lines) {}
    public record AdjustReq(@NotNull Long pid, @NotBlank String type, @Min(1) @Max(1000000) int qty, @NotBlank @Size(max = 100) String ref) {}
    public record ReturnReq(@NotBlank String no, @NotNull Long pid, @Min(1) @Max(1000000) int qty) {}
    public record LoginReq(@NotBlank @Size(max = 100) String username, @NotBlank @Size(max = 200) String password) {}
}
