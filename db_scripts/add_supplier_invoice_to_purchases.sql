-- ==============================================================================
-- AGREGAR NÚMERO DE FACTURA DE PROVEEDOR (Y METADATOS) A COMPRAS
-- Idempotente: seguro para ejecutar múltiples veces en Supabase SQL Editor.
-- ==============================================================================

-- 1. Carnicería (esquema public)
ALTER TABLE IF EXISTS public.purchase_orders
ADD COLUMN IF NOT EXISTS supplier_invoice_number TEXT,
ADD COLUMN IF NOT EXISTS notes TEXT,
ADD COLUMN IF NOT EXISTS supplier_phone TEXT,
ADD COLUMN IF NOT EXISTS supplier_email TEXT;

CREATE INDEX IF NOT EXISTS idx_public_purchase_orders_supplier_invoice
ON public.purchase_orders (supplier_invoice_number)
WHERE supplier_invoice_number IS NOT NULL;

-- 2. MotoTech (esquema mototech)
ALTER TABLE IF EXISTS mototech.purchase_orders
ADD COLUMN IF NOT EXISTS supplier_invoice_number TEXT,
ADD COLUMN IF NOT EXISTS notes TEXT,
ADD COLUMN IF NOT EXISTS supplier_phone TEXT,
ADD COLUMN IF NOT EXISTS supplier_email TEXT;

CREATE INDEX IF NOT EXISTS idx_mototech_purchase_orders_supplier_invoice
ON mototech.purchase_orders (supplier_invoice_number)
WHERE supplier_invoice_number IS NOT NULL;

