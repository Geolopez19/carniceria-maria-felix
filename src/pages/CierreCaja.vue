<template>
  <div class="max-w-7xl mx-auto flex flex-col gap-6 tabular-nums">
    <!-- Ticket térmico Z-Report (teletransportado / oculto en pantalla) -->
    <ReceiptCierreTicket
      ref="ticketRef"
      :cierre="printingSnapshot.cierre"
      :resumen="printingSnapshot.resumen"
      :movimientos="printingSnapshot.movimientos"
      :businessInfo="businessStore.settings"
      :fecha="printingSnapshot.fecha"
    />

    <!-- Encabezado GL Solutions · Noche y Menta -->
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div class="flex flex-col gap-1">
        <div class="flex flex-wrap items-center gap-3">
          <h1 class="text-[28px] md:text-[32px] font-extrabold tracking-[-0.03em] text-[#14153A] m-0">
            Cierre de caja
          </h1>
          <span
            v-if="!isInitialLoading && !isMissingBackend"
            class="px-3 py-1 rounded-full text-[12px] font-extrabold inline-flex items-center gap-1.5"
            :class="shiftStatusPillClass"
          >
            <component :is="shiftStatusIcon" class="w-3.5 h-3.5" aria-hidden="true" />
            <span>{{ shiftStatusLabel }}</span>
          </span>
        </div>
        <p class="text-[15px] text-[#54587A] m-0">
          Arqueo diario, control de efectivo y movimientos del turno ({{ formattedSelectedDate }}).
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
        <DatePicker
          v-model="selectedDateObj"
          dateFormat="dd/mm/yy"
          showIcon
          aria-label="Fecha del cierre de caja"
          class="w-full sm:w-44"
        />

        <button
          v-if="!cierreAbierto && !isMissingBackend"
          type="button"
          @click="openTurnoModal"
          :disabled="isInitialLoading || isSubmitting"
          class="min-h-[48px] px-5 rounded-full border border-[#E1E4F0] bg-white text-[#23235B] font-bold text-[14px] inline-flex items-center justify-center gap-2 cursor-pointer hover:bg-[#F3F5FA] disabled:opacity-50"
        >
          <Unlock class="w-4 h-4" aria-hidden="true" />
          <span>Abrir turno</span>
        </button>

        <button
          type="button"
          @click="handlePrintCurrent"
          :disabled="isInitialLoading || isMissingBackend"
          class="min-h-[48px] px-4 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] font-bold text-[14px] inline-flex items-center justify-center gap-2 cursor-pointer hover:bg-[#F3F5FA] disabled:opacity-50"
        >
          <Printer class="w-4 h-4" aria-hidden="true" />
          <span>Ticket</span>
        </button>

        <button
          type="button"
          @click="handleDownloadCurrentPDF"
          :disabled="isInitialLoading || isMissingBackend"
          class="min-h-[48px] px-4 rounded-full border border-[#E1E4F0] bg-white text-[#23235B] font-bold text-[14px] inline-flex items-center justify-center gap-2 cursor-pointer hover:bg-[#F3F5FA] disabled:opacity-50"
        >
          <Download class="w-4 h-4" aria-hidden="true" />
          <span>PDF</span>
        </button>

        <!-- Único botón menta de la pantalla -->
        <button
          type="button"
          @click="openCerrarCajaModal"
          :disabled="isInitialLoading || isSubmitting || isMissingBackend"
          class="min-h-[50px] px-6 rounded-full border-0 bg-[#7FD8BE] text-[#14153A] font-extrabold text-[15px] inline-flex items-center justify-center gap-2 cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-50 w-full sm:w-auto"
        >
          <Lock class="w-4 h-4" aria-hidden="true" />
          <span>Cerrar caja</span>
        </button>
      </div>
    </div>

    <!-- Banner de migración SQL faltante -->
    <div
      v-if="isMissingBackend"
      role="alert"
      class="bg-[#FFF1E0] border border-[#F5D0A9] text-[#8A4B00] rounded-[24px] p-5 flex flex-col gap-2"
    >
      <div class="flex items-center gap-2.5 font-extrabold text-[15px]">
        <AlertTriangle class="w-5 h-5 shrink-0" aria-hidden="true" />
        <span>Falta activar las tablas y funciones de Cierre de Caja en Supabase</span>
      </div>
      <p class="m-0 text-[14px] leading-relaxed">
        Ejecuta el script <code class="font-mono font-bold bg-white/70 px-2 py-0.5 rounded">db_scripts/create_cierre_caja.sql</code> en el SQL Editor de Supabase para habilitar el arqueo diario en Carnicería y MotoTech.
      </p>
    </div>

    <!-- Banner estándar de error / actualización -->
    <QueryBanner
      v-else-if="isError || isRefreshing"
      :is-error="isError"
      :is-refreshing="isRefreshing"
      error-message="No pudimos cargar el resumen de caja para esta fecha."
      @retry="refetchAll"
    />

    <!-- Skeleton inicial -->
    <template v-if="isInitialLoading">
      <div class="bg-[#23235B] rounded-[28px] p-7 h-44 flex flex-col justify-between">
        <span class="gl-sk-dark h-4 w-40"></span>
        <span class="gl-sk-dark h-12 w-60"></span>
        <span class="gl-sk-dark h-4 w-80"></span>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div v-for="i in 4" :key="i" class="bg-white border border-[#E1E4F0] rounded-[24px] p-5 h-28 flex flex-col gap-2">
          <span class="gl-sk h-4 w-28"></span>
          <span class="gl-sk h-8 w-36"></span>
        </div>
      </div>
      <div class="bg-white border border-[#E1E4F0] rounded-[28px] p-4">
        <TableSkeleton :rows="5" :columns="4" />
      </div>
    </template>

    <template v-else-if="!isMissingBackend">
      <!-- Tarjeta Héroe: Efectivo esperado en caja -->
      <section class="bg-[#23235B] text-white rounded-[28px] p-6 sm:p-8 flex flex-wrap items-center justify-between gap-6">
        <div class="flex-1 min-w-[260px] flex flex-col gap-2">
          <span class="text-[14px] font-semibold text-[#C9CCEB]">Efectivo esperado en caja</span>
          <span class="text-[38px] sm:text-[52px] font-extrabold tracking-[-0.04em] leading-[1.05] gl-fade-in">
            {{ isError ? '—' : formatCurrency(efectivoEsperado) }}
          </span>
          <p class="m-0 text-[13px] text-[#C9CCEB] leading-relaxed">
            Fondo inicial ({{ formatCurrency(fondoInicialEfectivo) }})
            + Ventas efectivo ({{ formatCurrency(resumen.ventas_efectivo) }})
            <template v-if="companyStore.isMotoTech">
              + Abonos efectivo ({{ formatCurrency(resumen.abonos_efectivo) }})
            </template>
            + Ingresos ({{ formatCurrency(resumen.ingresos_caja) }})
            − Retiros/Gastos ({{ formatCurrency(resumen.egresos_caja) }})
            − Compras efectivo ({{ formatCurrency(resumen.compras_efectivo) }})
          </p>
        </div>

        <div class="w-full sm:w-auto min-w-[240px] bg-white/10 rounded-[22px] p-5 flex flex-col gap-2">
          <div class="flex items-center justify-between gap-3">
            <span class="text-[13px] font-semibold text-[#C9CCEB]">Diferencia actual</span>
            <span class="px-3 py-1 rounded-full text-[12px] font-extrabold" :class="diffStatus.pillClass">
              {{ diffStatus.label }}
            </span>
          </div>
          <span class="text-[28px] font-extrabold tracking-[-0.03em]">
            {{ formatSignedCurrency(diferenciaActual) }}
          </span>
          <span class="text-[12px] text-[#C9CCEB]">
            Contado: <strong class="text-white">{{ formatCurrency(efectivoContadoNumerico) }}</strong>
            · {{ resumen.cantidad_ventas || 0 }} {{ (resumen.cantidad_ventas || 0) === 1 ? 'venta' : 'ventas' }} del día
          </span>
        </div>
      </section>

      <!-- Desglose por método de pago y operación del día -->
      <section class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="bg-white border border-[#E1E4F0] rounded-[24px] p-5 flex flex-col gap-2">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[13px] font-semibold text-[#54587A]">Ventas en efectivo</span>
            <div class="w-9 h-9 rounded-[12px] bg-[#E3F6EC] text-[#17714A] flex items-center justify-center shrink-0">
              <Banknote class="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          <span class="text-[26px] font-extrabold tracking-[-0.03em] text-[#14153A]">
            {{ formatCurrency(resumen.ventas_efectivo) }}
          </span>
          <span class="text-[12px] text-[#54587A]">
            Recibido: {{ formatCurrency(resumen.total_recibido_efectivo) }} · Vuelto: {{ formatCurrency(resumen.total_vuelto) }}
          </span>
        </div>

        <div class="bg-white border border-[#E1E4F0] rounded-[24px] p-5 flex flex-col gap-2">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[13px] font-semibold text-[#54587A]">Tarjeta</span>
            <div class="w-9 h-9 rounded-[12px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center shrink-0">
              <CreditCard class="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          <span class="text-[26px] font-extrabold tracking-[-0.03em] text-[#14153A]">
            {{ formatCurrency(resumen.ventas_tarjeta) }}
          </span>
          <span class="text-[12px] text-[#54587A]">No suma al efectivo físico</span>
        </div>

        <div class="bg-white border border-[#E1E4F0] rounded-[24px] p-5 flex flex-col gap-2">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[13px] font-semibold text-[#54587A]">Transferencia</span>
            <div class="w-9 h-9 rounded-[12px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center shrink-0">
              <ArrowRightLeft class="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          <span class="text-[26px] font-extrabold tracking-[-0.03em] text-[#14153A]">
            {{ formatCurrency(resumen.ventas_transferencia) }}
          </span>
          <span class="text-[12px] text-[#54587A]">
            <template v-if="Number(resumen.ventas_otro || 0) > 0">
              Otros métodos: {{ formatCurrency(resumen.ventas_otro) }}
            </template>
            <template v-else>Depósito directo en banco</template>
          </span>
        </div>

        <div class="bg-white border border-[#E1E4F0] rounded-[24px] p-5 flex flex-col gap-2">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[13px] font-semibold text-[#54587A]">Crédito (por cobrar)</span>
            <div class="w-9 h-9 rounded-[12px] bg-[#FFF1E0] text-[#8A4B00] flex items-center justify-center shrink-0">
              <Clock class="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          <span
            class="text-[26px] font-extrabold tracking-[-0.03em]"
            :class="Number(resumen.ventas_credito || 0) > 0 ? 'text-[#8A4B00]' : 'text-[#14153A]'"
          >
            {{ formatCurrency(resumen.ventas_credito) }}
          </span>
          <span class="text-[12px] text-[#54587A]">Facturado al crédito hoy</span>
        </div>

        <!-- MotoTech: Abonos y Apartados -->
        <template v-if="companyStore.isMotoTech">
          <div class="bg-white border border-[#E1E4F0] rounded-[24px] p-5 flex flex-col gap-2">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[13px] font-semibold text-[#54587A]">Abonos de apartados</span>
              <div class="w-9 h-9 rounded-[12px] bg-[#E3F6EC] text-[#17714A] flex items-center justify-center shrink-0">
                <BookmarkCheck class="w-4 h-4" aria-hidden="true" />
              </div>
            </div>
            <span class="text-[26px] font-extrabold tracking-[-0.03em] text-[#14153A]">
              {{ formatCurrency(Number(resumen.abonos_efectivo || 0) + Number(resumen.abonos_otros || 0)) }}
            </span>
            <span class="text-[12px] text-[#54587A]">
              Efectivo: {{ formatCurrency(resumen.abonos_efectivo) }} · Otros: {{ formatCurrency(resumen.abonos_otros) }}
            </span>
          </div>

          <div class="bg-white border border-[#E1E4F0] rounded-[24px] p-5 flex flex-col gap-2">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[13px] font-semibold text-[#54587A]">Apartados entregados</span>
              <div class="w-9 h-9 rounded-[12px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center shrink-0">
                <Receipt class="w-4 h-4" aria-hidden="true" />
              </div>
            </div>
            <span class="text-[26px] font-extrabold tracking-[-0.03em] text-[#14153A]">
              {{ formatCurrency(resumen.apartados_entregados_total) }}
            </span>
            <span class="text-[12px] text-[#54587A]">Informativo (ya cobrado en abonos)</span>
          </div>
        </template>

        <div class="bg-white border border-[#E1E4F0] rounded-[24px] p-5 flex flex-col gap-2">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[13px] font-semibold text-[#54587A]">Compras pagadas en efectivo</span>
            <div class="w-9 h-9 rounded-[12px] bg-[#FFF1E0] text-[#8A4B00] flex items-center justify-center shrink-0">
              <Truck class="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          <span class="text-[26px] font-extrabold tracking-[-0.03em] text-[#14153A]">
            {{ formatCurrency(resumen.compras_efectivo) }}
          </span>
          <span class="text-[12px] text-[#54587A]">Deducido del efectivo en caja</span>
        </div>

        <div class="bg-white border border-[#E1E4F0] rounded-[24px] p-5 flex flex-col gap-2">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[13px] font-semibold text-[#54587A]">Ventas anuladas</span>
            <div class="w-9 h-9 rounded-[12px] bg-[#FDE9E3] text-[#9B2C1F] flex items-center justify-center shrink-0">
              <Ban class="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          <span
            class="text-[26px] font-extrabold tracking-[-0.03em]"
            :class="Number(resumen.cantidad_canceladas || 0) > 0 ? 'text-[#9B2C1F]' : 'text-[#14153A]'"
          >
            {{ formatCurrency(resumen.total_cancelado) }}
          </span>
          <span class="text-[12px] text-[#54587A]">
            {{ resumen.cantidad_canceladas || 0 }} {{ (resumen.cantidad_canceladas || 0) === 1 ? 'factura anulada' : 'facturas anuladas' }}
          </span>
        </div>
      </section>

      <!-- Arqueo físico + Movimientos de caja -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <!-- Columna izquierda: Conteo físico de caja -->
        <section class="lg:col-span-6 bg-white border border-[#E1E4F0] rounded-[28px] p-6 flex flex-col gap-5">
          <div class="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#EAECF5]">
            <div class="flex items-center gap-3">
              <div class="w-11 h-11 rounded-[14px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center shrink-0">
                <Calculator class="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h2 class="m-0 text-[20px] font-extrabold tracking-[-0.02em] text-[#14153A]">Arqueo físico</h2>
                <p class="m-0 text-[13px] text-[#54587A]">Ingresa el efectivo contado o usa el desglose por billete</p>
              </div>
            </div>
            <button
              type="button"
              @click="useDenominations = !useDenominations"
              class="min-h-[44px] px-4 rounded-full border border-[#E1E4F0] bg-[#F3F5FA] text-[#23235B] font-bold text-[13px] cursor-pointer hover:bg-[#E8EAF8]"
            >
              {{ useDenominations ? 'Ocultar billetes' : 'Contar por billetes' }}
            </button>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div class="flex flex-col gap-1.5">
              <label for="cierre_fondo_inicial" class="text-[14px] font-bold text-[#14153A]">
                Fondo inicial (apertura)
              </label>
              <InputNumber
                inputId="cierre_fondo_inicial"
                v-model="fondoInicialInput"
                mode="currency"
                currency="NIO"
                locale="es-NI"
                :min="0"
                :minFractionDigits="2"
                :maxFractionDigits="2"
                :disabled="Boolean(cierreAbierto)"
                fluid
                inputClass="!h-[54px] !rounded-[16px] !border-[#E1E4F0] !font-extrabold !text-[16px]"
              />
              <span class="text-[12px] text-[#54587A]">
                {{ cierreAbierto ? 'Definido al abrir el turno actual.' : 'Base de caja para el arqueo.' }}
              </span>
            </div>

            <div class="flex flex-col gap-1.5">
              <label for="cierre_efectivo_contado" class="text-[14px] font-bold text-[#14153A]">
                Efectivo contado en caja
              </label>
              <InputNumber
                inputId="cierre_efectivo_contado"
                v-model="efectivoContado"
                mode="currency"
                currency="NIO"
                locale="es-NI"
                :min="0"
                :minFractionDigits="2"
                :maxFractionDigits="2"
                :disabled="useDenominations"
                fluid
                inputClass="!h-[54px] !rounded-[16px] !border-[#E1E4F0] !font-extrabold !text-[18px] !text-[#14153A]"
              />
              <span class="text-[12px] text-[#54587A]">
                {{ useDenominations ? 'Calculado automáticamente desde los billetes.' : 'Total físico contado en gaveta.' }}
              </span>
            </div>
          </div>

          <!-- Desglose por denominaciones de Córdoba -->
          <div v-if="useDenominations" class="bg-[#F3F5FA] border border-[#E1E4F0] rounded-[20px] p-4 flex flex-col gap-3">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[13px] font-extrabold text-[#14153A]">Billetes y monedas (C$)</span>
              <button
                type="button"
                @click="resetDenominations"
                class="min-h-[44px] px-3.5 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] text-[12px] font-bold cursor-pointer hover:text-[#14153A]"
              >
                Limpiar conteo
              </button>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <div
                v-for="bill in BILL_DENOMINATIONS"
                :key="bill"
                class="bg-white border border-[#E1E4F0] rounded-[14px] p-2.5 flex items-center justify-between gap-2"
              >
                <span class="text-[13px] font-extrabold text-[#23235B] shrink-0">C$ {{ bill }}</span>
                <InputNumber
                  v-model="denominaciones[String(bill)]"
                  :min="0"
                  :max="9999"
                  :maxFractionDigits="0"
                  :aria-label="`Cantidad de billetes o monedas de C$ ${bill}`"
                  inputClass="!w-20 !h-[40px] !text-right !rounded-[10px] !border-[#E1E4F0] !font-bold !text-[14px] !px-2"
                />
              </div>
              <div class="bg-white border border-[#E1E4F0] rounded-[14px] p-2.5 flex items-center justify-between gap-2 col-span-2 sm:col-span-3">
                <span class="text-[13px] font-extrabold text-[#23235B]">Monedas / suelto (monto C$)</span>
                <InputNumber
                  v-model="denominaciones.monedas"
                  mode="currency"
                  currency="NIO"
                  locale="es-NI"
                  :min="0"
                  :minFractionDigits="2"
                  :maxFractionDigits="2"
                  aria-label="Monto en monedas sueltas"
                  inputClass="!w-36 !h-[40px] !text-right !rounded-[10px] !border-[#E1E4F0] !font-bold !text-[14px] !px-2"
                />
              </div>
            </div>
          </div>

          <div class="flex flex-col gap-1.5">
            <label for="cierre_notas" class="text-[14px] font-bold text-[#14153A]">Observaciones del cierre</label>
            <textarea
              id="cierre_notas"
              v-model="notasCierre"
              rows="2"
              placeholder="Ej. Sobrante por redondeo, entrega de turno..."
              class="w-full p-3.5 rounded-[16px] border border-[#E1E4F0] bg-white text-[14px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B] resize-none"
            ></textarea>
          </div>
        </section>

        <!-- Columna derecha: Movimientos manuales de caja -->
        <section class="lg:col-span-6 bg-white border border-[#E1E4F0] rounded-[28px] p-6 flex flex-col gap-5">
          <div class="flex items-center gap-3 pb-4 border-b border-[#EAECF5]">
            <div class="w-11 h-11 rounded-[14px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center shrink-0">
              <Wallet class="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 class="m-0 text-[20px] font-extrabold tracking-[-0.02em] text-[#14153A]">Movimientos de caja</h2>
              <p class="m-0 text-[13px] text-[#54587A]">Registra ingresos, retiros o gastos menores en efectivo</p>
            </div>
          </div>

          <form @submit.prevent="handleAddMovimiento" class="bg-[#F3F5FA] border border-[#E1E4F0] rounded-[20px] p-4 flex flex-col gap-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div role="tablist" aria-label="Tipo de movimiento" class="inline-flex p-1 bg-white border border-[#E1E4F0] rounded-full gap-1">
                <button
                  v-for="opt in movimientoTipoOptions"
                  :key="opt.value"
                  type="button"
                  role="tab"
                  :aria-selected="movForm.tipo === opt.value"
                  @click="movForm.tipo = opt.value"
                  class="min-h-[44px] px-4 rounded-full border-0 text-[13px] font-bold cursor-pointer transition-colors"
                  :class="movForm.tipo === opt.value ? 'bg-[#23235B] text-white' : 'bg-transparent text-[#43476B] hover:text-[#14153A]'"
                >
                  {{ opt.label }}
                </button>
              </div>
              <span class="text-[12px] font-semibold text-[#54587A]">
                {{ movForm.tipo === 'ingreso' ? 'Suma al efectivo' : 'Resta al efectivo' }}
              </span>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div class="sm:col-span-5 flex flex-col gap-1">
                <label for="mov_monto" class="text-[13px] font-bold text-[#14153A]">Monto</label>
                <InputNumber
                  inputId="mov_monto"
                  v-model="movForm.monto"
                  mode="currency"
                  currency="NIO"
                  locale="es-NI"
                  :min="0.01"
                  :minFractionDigits="2"
                  :maxFractionDigits="2"
                  fluid
                  inputClass="!h-[48px] !rounded-[14px] !border-[#E1E4F0] !bg-white !font-bold !text-[15px]"
                />
              </div>
              <div class="sm:col-span-7 flex flex-col gap-1">
                <label for="mov_motivo" class="text-[13px] font-bold text-[#14153A]">Motivo</label>
                <input
                  id="mov_motivo"
                  v-model="movForm.motivo"
                  type="text"
                  placeholder="Ej. Pago de flete, bolsas, retiro parcial"
                  class="h-[48px] px-3.5 rounded-[14px] border border-[#E1E4F0] bg-white text-[14px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
                />
              </div>
            </div>

            <div class="flex justify-end">
              <button
                type="submit"
                :disabled="isAddingMov"
                class="min-h-[46px] px-5 rounded-full border-0 bg-[#23235B] text-white font-bold text-[14px] inline-flex items-center gap-2 cursor-pointer hover:opacity-95 disabled:opacity-50"
              >
                <Plus class="w-4 h-4" aria-hidden="true" />
                <span>{{ isAddingMov ? 'Guardando...' : 'Registrar movimiento' }}</span>
              </button>
            </div>
          </form>

          <div v-if="movimientos.length === 0" class="py-8 text-center text-[14px] text-[#54587A]">
            No hay movimientos manuales registrados para esta fecha.
          </div>

          <div v-else class="flex flex-col divide-y divide-[#EAECF5]">
            <div
              v-for="mov in movimientos"
              :key="mov.id"
              class="py-3 flex items-center justify-between gap-3"
            >
              <div class="flex items-center gap-3 min-w-0">
                <span
                  class="px-2.5 py-1 rounded-full text-[11px] font-extrabold shrink-0"
                  :class="mov.tipo === 'ingreso' ? 'bg-[#E3F6EC] text-[#17714A]' : 'bg-[#FFF1E0] text-[#8A4B00]'"
                >
                  {{ movTipoLabel(mov.tipo) }}
                </span>
                <div class="flex flex-col min-w-0">
                  <span class="text-[14px] font-bold text-[#14153A] truncate">{{ mov.motivo }}</span>
                  <span class="text-[12px] text-[#54587A]">
                    {{ mov.created_by_name || 'Sistema' }} · {{ formatShortTime(mov.created_at) }}
                  </span>
                </div>
              </div>
              <span
                class="text-[15px] font-extrabold shrink-0"
                :class="mov.tipo === 'ingreso' ? 'text-[#17714A]' : 'text-[#9B2C1F]'"
              >
                {{ mov.tipo === 'ingreso' ? '+' : '-' }}{{ formatCurrency(mov.monto) }}
              </span>
            </div>
          </div>
        </section>
      </div>

      <!-- Historial de cierres -->
      <section class="bg-white border border-[#E1E4F0] rounded-[28px] overflow-hidden">
        <div class="px-6 py-5 border-b border-[#EAECF5] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="m-0 text-[20px] font-extrabold tracking-[-0.02em] text-[#14153A]">Historial de cierres</h2>
            <p class="m-0 text-[13px] text-[#54587A]">Últimos cierres registrados en {{ companyStore.currentCompany.shortName }}</p>
          </div>
          <span class="px-3 py-1 rounded-full bg-[#E8EAF8] text-[#23235B] text-[12px] font-extrabold">
            {{ historialCierres.length }} {{ historialCierres.length === 1 ? 'registro' : 'registros' }}
          </span>
        </div>

        <div v-if="historialCierres.length === 0" class="py-10 text-center text-[14px] text-[#54587A]">
          Todavía no se ha cerrado ninguna caja.
        </div>

        <template v-else>
          <!-- Móvil -->
          <div class="md:hidden p-4 flex flex-col gap-3">
            <div
              v-for="item in historialCierres"
              :key="item.id"
              class="border border-[#E1E4F0] rounded-[20px] p-4 flex flex-col gap-3"
            >
              <div class="flex items-start justify-between gap-2">
                <div>
                  <span class="text-[15px] font-extrabold text-[#14153A] block">
                    {{ formatClosingDate(item.fecha_cierre) }}
                  </span>
                  <span class="text-[12px] text-[#54587A]">
                    {{ item.closed_by_name || item.opened_by_name || 'Usuario' }} · {{ item.status === 'cerrado' ? 'Cerrado' : 'Abierto' }}
                  </span>
                </div>
                <span class="px-2.5 py-1 rounded-full text-[11px] font-extrabold" :class="getDiffMeta(item.diferencia).pillClass">
                  {{ getDiffMeta(item.diferencia).label }}
                </span>
              </div>

              <div class="grid grid-cols-3 gap-2 text-[12px] bg-[#F3F5FA] rounded-[14px] p-3">
                <div>
                  <span class="text-[#54587A] block">Esperado</span>
                  <strong class="text-[#14153A]">{{ formatCurrency(item.efectivo_esperado) }}</strong>
                </div>
                <div>
                  <span class="text-[#54587A] block">Contado</span>
                  <strong class="text-[#14153A]">{{ formatCurrency(item.efectivo_contado) }}</strong>
                </div>
                <div>
                  <span class="text-[#54587A] block">Diferencia</span>
                  <strong :class="getDiffMeta(item.diferencia).textClass">{{ formatSignedCurrency(item.diferencia) }}</strong>
                </div>
              </div>

              <div class="flex gap-2">
                <button
                  type="button"
                  @click="handlePrintHistorical(item)"
                  class="flex-1 min-h-[44px] rounded-full border border-[#E1E4F0] bg-white text-[#43476B] font-bold text-[13px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Printer class="w-4 h-4" aria-hidden="true" />
                  <span>Ticket</span>
                </button>
                <button
                  type="button"
                  @click="handleDownloadHistoricalPDF(item)"
                  class="flex-1 min-h-[44px] rounded-full border border-[#E1E4F0] bg-white text-[#23235B] font-bold text-[13px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download class="w-4 h-4" aria-hidden="true" />
                  <span>PDF</span>
                </button>
              </div>
            </div>
          </div>

          <!-- Escritorio -->
          <div class="hidden md:block">
            <DataTable :value="historialCierres" stripedRows paginator :rows="10" class="gl-table">
              <Column field="fecha_cierre" header="Fecha" style="min-width: 140px">
                <template #body="{ data }">
                  <div class="flex flex-col">
                    <span class="font-extrabold text-[#14153A]">{{ formatClosingDate(data.fecha_cierre) }}</span>
                    <span class="text-[11px] text-[#54587A]">{{ formatShortTime(data.closed_at || data.opened_at) }}</span>
                  </div>
                </template>
              </Column>

              <Column field="closed_by_name" header="Responsable" style="min-width: 170px">
                <template #body="{ data }">
                  <span class="font-semibold text-[#14153A]">{{ data.closed_by_name || data.opened_by_name || '—' }}</span>
                </template>
              </Column>

              <Column field="efectivo_esperado" header="Esperado" headerClass="text-right" bodyClass="text-right">
                <template #body="{ data }">
                  <span class="font-bold text-[#14153A]">{{ formatCurrency(data.efectivo_esperado) }}</span>
                </template>
              </Column>

              <Column field="efectivo_contado" header="Contado" headerClass="text-right" bodyClass="text-right">
                <template #body="{ data }">
                  <span class="font-bold text-[#14153A]">{{ formatCurrency(data.efectivo_contado ?? 0) }}</span>
                </template>
              </Column>

              <Column field="diferencia" header="Diferencia" headerClass="text-right" bodyClass="text-right">
                <template #body="{ data }">
                  <span class="font-extrabold" :class="getDiffMeta(data.diferencia).textClass">
                    {{ formatSignedCurrency(data.diferencia) }}
                  </span>
                </template>
              </Column>

              <Column header="Resultado" style="width: 130px">
                <template #body="{ data }">
                  <span class="px-3 py-1 rounded-full text-[11px] font-extrabold inline-block" :class="getDiffMeta(data.diferencia).pillClass">
                    {{ getDiffMeta(data.diferencia).label }}
                  </span>
                </template>
              </Column>

              <Column header="Comprobantes" headerClass="text-center" bodyClass="text-center" style="width: 120px">
                <template #body="{ data }">
                  <div class="flex justify-center gap-1">
                    <button
                      type="button"
                      @click="handlePrintHistorical(data)"
                      aria-label="Imprimir ticket del cierre"
                      title="Imprimir ticket"
                      class="w-11 h-11 rounded-full border-0 bg-transparent hover:bg-[#E8EAF8] text-[#23235B] flex items-center justify-center cursor-pointer"
                    >
                      <Printer class="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      @click="handleDownloadHistoricalPDF(data)"
                      aria-label="Descargar PDF del cierre"
                      title="Descargar PDF"
                      class="w-11 h-11 rounded-full border-0 bg-transparent hover:bg-[#E3F6EC] text-[#17714A] flex items-center justify-center cursor-pointer"
                    >
                      <Download class="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </template>
              </Column>
            </DataTable>
          </div>
        </template>
      </section>
    </template>

    <!-- Modal: Abrir Turno -->
    <Dialog
      v-model:visible="abrirModalVisible"
      modal
      header="Abrir turno de caja"
      class="w-full max-w-md mx-4"
    >
      <div class="flex flex-col gap-4 tabular-nums">
        <p class="m-0 text-[14px] text-[#54587A]">
          Registra el fondo inicial en efectivo con el que inicia la caja para el {{ formattedSelectedDate }}.
        </p>

        <div class="flex flex-col gap-1.5">
          <label for="abrir_fondo" class="text-[14px] font-bold text-[#14153A]">Fondo inicial (C$)</label>
          <InputNumber
            inputId="abrir_fondo"
            v-model="abrirForm.fondoInicial"
            mode="currency"
            currency="NIO"
            locale="es-NI"
            :min="0"
            :minFractionDigits="2"
            :maxFractionDigits="2"
            fluid
            inputClass="!h-[54px] !rounded-[16px] !border-[#E1E4F0] !font-extrabold !text-[18px]"
          />
        </div>

        <div class="flex flex-col gap-1.5">
          <label for="abrir_notas" class="text-[14px] font-bold text-[#14153A]">Notas (opcional)</label>
          <input
            id="abrir_notas"
            v-model="abrirForm.notas"
            type="text"
            placeholder="Ej. Turno mañana"
            class="h-[54px] px-4 rounded-[16px] border border-[#E1E4F0] bg-white text-[15px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
          />
        </div>
      </div>

      <template #footer>
        <div class="flex justify-end gap-2.5">
          <button
            type="button"
            @click="abrirModalVisible = false"
            class="min-h-[48px] px-5 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] font-bold text-[14px] cursor-pointer hover:bg-[#F3F5FA]"
          >
            Cancelar
          </button>
          <button
            type="button"
            :disabled="isSubmitting"
            @click="confirmAbrirTurno"
            class="min-h-[48px] px-6 rounded-full border-0 bg-[#23235B] text-white font-bold text-[14px] cursor-pointer hover:opacity-95 disabled:opacity-50"
          >
            {{ isSubmitting ? 'Abriendo...' : 'Confirmar apertura' }}
          </button>
        </div>
      </template>
    </Dialog>

    <!-- Modal: Confirmar Cierre de Caja -->
    <Dialog
      v-model:visible="cerrarModalVisible"
      modal
      header="Confirmar cierre de caja"
      class="w-full max-w-md mx-4"
    >
      <div class="flex flex-col gap-4 tabular-nums">
        <p class="m-0 text-[14px] text-[#54587A]">
          Verifica los montos del arqueo antes de guardar el cierre definitivo del {{ formattedSelectedDate }}.
        </p>

        <div class="bg-[#F3F5FA] border border-[#E1E4F0] rounded-[20px] p-4 flex flex-col gap-2.5">
          <div class="flex justify-between text-[14px]">
            <span class="text-[#54587A] font-semibold">Efectivo esperado</span>
            <strong class="text-[#14153A]">{{ formatCurrency(efectivoEsperado) }}</strong>
          </div>
          <div class="flex justify-between text-[14px]">
            <span class="text-[#54587A] font-semibold">Efectivo contado</span>
            <strong class="text-[#14153A]">{{ formatCurrency(efectivoContadoNumerico) }}</strong>
          </div>
          <div class="h-px bg-[#EAECF5]"></div>
          <div class="flex justify-between items-center text-[15px]">
            <span class="font-bold text-[#14153A]">Diferencia</span>
            <span class="px-3 py-1 rounded-full text-[12px] font-extrabold" :class="diffStatus.pillClass">
              {{ diffStatus.label }} ({{ formatSignedCurrency(diferenciaActual) }})
            </span>
          </div>
        </div>
      </div>

      <template #footer>
        <div class="flex justify-end gap-2.5">
          <button
            type="button"
            @click="cerrarModalVisible = false"
            class="min-h-[48px] px-5 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] font-bold text-[14px] cursor-pointer hover:bg-[#F3F5FA]"
          >
            Revisar
          </button>
          <button
            type="button"
            :disabled="isSubmitting"
            @click="confirmCerrarCaja"
            class="min-h-[48px] px-6 rounded-full border-0 bg-[#23235B] text-white font-bold text-[14px] cursor-pointer hover:opacity-95 disabled:opacity-50"
          >
            {{ isSubmitting ? 'Cerrando...' : 'Confirmar cierre' }}
          </button>
        </div>
      </template>
    </Dialog>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted } from 'vue'
import { useQuery, useQueryClient, keepPreviousData } from '@tanstack/vue-query'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import DatePicker from 'primevue/datepicker'
import Dialog from 'primevue/dialog'
import InputNumber from 'primevue/inputnumber'
import {
  Lock,
  Unlock,
  Printer,
  Download,
  AlertTriangle,
  Banknote,
  CreditCard,
  ArrowRightLeft,
  Clock,
  BookmarkCheck,
  Receipt,
  Truck,
  Ban,
  Calculator,
  Wallet,
  Plus,
  CheckCircle2
} from 'lucide-vue-next'
import { useCompanyStore } from '../stores/companyStore'
import { useBusinessStore } from '../stores/businessStore'
import {
  getCierrePreview,
  listCierres,
  abrirCaja,
  registrarMovimientoCaja,
  cerrarCaja
} from '../services/cierreCaja'
import { formatCurrency } from '../utils/calculations'
import { getLocalDateString, parseDate } from '../utils/dateUtils'
import { handleError, showSuccess, showWarning } from '../utils/errorHandler'
import { resolveQueryState } from '../composables/useQueryState'
import { downloadCierreCajaPDF } from '../utils/downloadPDF'
import QueryBanner from '../components/common/QueryBanner.vue'
import TableSkeleton from '../components/common/TableSkeleton.vue'
import ReceiptCierreTicket from '../components/sales/ReceiptCierreTicket.vue'

const BILL_DENOMINATIONS = [1000, 500, 200, 100, 50, 20, 10, 5, 1]

const companyStore = useCompanyStore()
const businessStore = useBusinessStore()
const queryClient = useQueryClient()

const selectedDateObj = ref(new Date())
const selectedFecha = computed(() => getLocalDateString(selectedDateObj.value || new Date()))
const formattedSelectedDate = computed(() => {
  const d = parseDate(selectedFecha.value)
  if (!d) return selectedFecha.value
  return d.toLocaleDateString('es-NI', { day: 'numeric', month: 'short', year: 'numeric' })
})

const previewQuery = useQuery({
  queryKey: ['cierre-caja', 'preview', computed(() => companyStore.activeCompanyId), selectedFecha],
  placeholderData: keepPreviousData,
  queryFn: () => getCierrePreview(selectedFecha.value)
})

const historyQuery = useQuery({
  queryKey: ['cierre-caja', 'history', computed(() => companyStore.activeCompanyId)],
  placeholderData: keepPreviousData,
  queryFn: () => listCierres(30)
})

const previewState = resolveQueryState(previewQuery, { isEmpty: () => false })
const isInitialLoading = previewState.isInitialLoading
const isRefreshing = computed(() => previewState.isRefreshing.value || historyQuery.isFetching.value)
const isError = previewState.isError

const isMissingBackend = computed(() => {
  const err = previewQuery.error.value || historyQuery.error.value
  if (!err) return false
  const msg = String(err.message || err).toLowerCase()
  return (
    err.code === 'CIERRE_MIGRATION_MISSING' ||
    err.code === 'PGRST202' ||
    err.code === 'PGRST205' ||
    err.code === '42883' ||
    err.code === '42P01' ||
    msg.includes('create_cierre_caja') ||
    msg.includes('cierres_caja')
  )
})

const previewData = computed(() => previewQuery.data.value || {})
const resumen = computed(() => previewData.value?.resumen || {})
const cierreAbierto = computed(() => previewData.value?.cierre_abierto || null)
const cierresDelDia = computed(() => previewData.value?.cierres_del_dia || [])
const movimientos = computed(() => previewData.value?.movimientos || [])
const historialCierres = computed(() => {
  const fromHistory = historyQuery.data.value
  if (Array.isArray(fromHistory) && fromHistory.length > 0) return fromHistory
  return previewData.value?.historial_reciente || []
})

const shiftStatusLabel = computed(() => {
  if (cierreAbierto.value) return 'Turno abierto'
  if (cierresDelDia.value.some(c => c.status === 'cerrado')) return 'Día cerrado'
  return 'Sin turno abierto'
})

const shiftStatusIcon = computed(() => {
  if (cierreAbierto.value) return CheckCircle2
  if (cierresDelDia.value.some(c => c.status === 'cerrado')) return Lock
  return Clock
})

const shiftStatusPillClass = computed(() => {
  if (cierreAbierto.value) return 'bg-[#E3F6EC] text-[#17714A]'
  if (cierresDelDia.value.some(c => c.status === 'cerrado')) return 'bg-[#E8EAF8] text-[#23235B]'
  return 'bg-[#FFF1E0] text-[#8A4B00]'
})

// Estado de arqueo físico
const fondoInicialInput = ref(0)
const efectivoContado = ref(0)
const notasCierre = ref('')
const useDenominations = ref(false)
const createEmptyDenominations = () => ({
  '1000': 0,
  '500': 0,
  '200': 0,
  '100': 0,
  '50': 0,
  '20': 0,
  '10': 0,
  '5': 0,
  '1': 0,
  monedas: 0
})
const denominaciones = ref(createEmptyDenominations())

watch(cierreAbierto, (val) => {
  if (val) {
    fondoInicialInput.value = Number(val.fondo_inicial || 0)
  } else {
    fondoInicialInput.value = Number(resumen.value?.fondo_inicial || 0)
  }
}, { immediate: true })

const denominationsTotal = computed(() => {
  let sum = Number(denominaciones.value.monedas || 0)
  for (const bill of BILL_DENOMINATIONS) {
    sum += bill * Number(denominaciones.value[String(bill)] || 0)
  }
  return Math.round(sum * 100) / 100
})

watch([useDenominations, denominationsTotal], ([active, total]) => {
  if (active) {
    efectivoContado.value = total
  }
})

const resetDenominations = () => {
  denominaciones.value = createEmptyDenominations()
}

const fondoInicialEfectivo = computed(() => {
  if (cierreAbierto.value) return Number(cierreAbierto.value.fondo_inicial || 0)
  return Number(fondoInicialInput.value || 0)
})

const efectivoEsperado = computed(() => {
  const r = resumen.value
  const baseSinFondo =
    Number(r.ventas_efectivo || 0) +
    Number(r.abonos_efectivo || 0) +
    Number(r.ingresos_caja || 0) -
    Number(r.egresos_caja || 0) -
    Number(r.compras_efectivo || 0)
  return Math.round((fondoInicialEfectivo.value + baseSinFondo) * 100) / 100
})

const efectivoContadoNumerico = computed(() => Number(efectivoContado.value || 0))
const diferenciaActual = computed(() => Math.round((efectivoContadoNumerico.value - efectivoEsperado.value) * 100) / 100)

const getDiffMeta = (diff) => {
  const n = Number(diff || 0)
  if (Math.abs(n) < 0.01) {
    return {
      label: 'Cuadrado',
      pillClass: 'bg-[#E3F6EC] text-[#17714A]',
      textClass: 'text-[#17714A]'
    }
  }
  if (n > 0) {
    return {
      label: 'Sobrante',
      pillClass: 'bg-[#E8EAF8] text-[#23235B]',
      textClass: 'text-[#23235B]'
    }
  }
  return {
    label: 'Faltante',
    pillClass: 'bg-[#FDE9E3] text-[#9B2C1F]',
    textClass: 'text-[#9B2C1F]'
  }
}

const diffStatus = computed(() => getDiffMeta(diferenciaActual.value))

const formatSignedCurrency = (val) => {
  const n = Number(val || 0)
  if (Math.abs(n) < 0.01) return formatCurrency(0)
  const prefix = n > 0 ? '+' : '-'
  return `${prefix}${formatCurrency(Math.abs(n))}`
}

const formatClosingDate = (iso) => {
  const d = parseDate(iso)
  if (!d) return iso || '—'
  return d.toLocaleDateString('es-NI', { day: 'numeric', month: 'short', year: 'numeric' })
}

const formatShortTime = (iso) => {
  const d = parseDate(iso)
  if (!d) return ''
  return d.toLocaleTimeString('es-NI', { hour: '2-digit', minute: '2-digit' })
}

const movTipoLabel = (t) => ({ ingreso: 'Ingreso', retiro: 'Retiro', gasto: 'Gasto' }[t] || t)

// Movimientos de caja
const movimientoTipoOptions = [
  { label: 'Ingreso', value: 'ingreso' },
  { label: 'Retiro', value: 'retiro' },
  { label: 'Gasto', value: 'gasto' }
]
const movForm = ref({ tipo: 'gasto', monto: null, motivo: '' })
const isAddingMov = ref(false)

const refetchAll = async () => {
  await queryClient.invalidateQueries({ queryKey: ['cierre-caja'] })
}

const handleAddMovimiento = async () => {
  const monto = Number(movForm.value.monto || 0)
  const motivo = (movForm.value.motivo || '').trim()
  if (monto <= 0) {
    showWarning('Ingresa un monto mayor a C$ 0.00')
    return
  }
  if (!motivo) {
    showWarning('Ingresa el motivo del movimiento')
    return
  }

  try {
    isAddingMov.value = true
    await registrarMovimientoCaja({
      cierreId: cierreAbierto.value?.id || null,
      fecha: selectedFecha.value,
      tipo: movForm.value.tipo,
      monto,
      motivo
    })
    showSuccess('Movimiento registrado en caja')
    movForm.value = { tipo: movForm.value.tipo, monto: null, motivo: '' }
    await refetchAll()
  } catch (err) {
    handleError(err, 'No se pudo registrar el movimiento')
  } finally {
    isAddingMov.value = false
  }
}

// Modales Abrir / Cerrar turno
const abrirModalVisible = ref(false)
const abrirForm = ref({ fondoInicial: 0, notas: '' })
const cerrarModalVisible = ref(false)
const isSubmitting = ref(false)

const openTurnoModal = () => {
  abrirForm.value = { fondoInicial: Number(fondoInicialInput.value || 0), notas: '' }
  abrirModalVisible.value = true
}

const confirmAbrirTurno = async () => {
  try {
    isSubmitting.value = true
    await abrirCaja({
      fecha: selectedFecha.value,
      fondoInicial: Number(abrirForm.value.fondoInicial || 0),
      notas: abrirForm.value.notas?.trim() || null
    })
    showSuccess('Turno de caja abierto')
    abrirModalVisible.value = false
    await refetchAll()
  } catch (err) {
    handleError(err, 'No se pudo abrir el turno de caja')
  } finally {
    isSubmitting.value = false
  }
}

const openCerrarCajaModal = () => {
  cerrarModalVisible.value = true
}

const confirmCerrarCaja = async () => {
  try {
    isSubmitting.value = true
    const denomsPayload = useDenominations.value ? { ...denominaciones.value } : {}
    await cerrarCaja({
      fecha: selectedFecha.value,
      efectivoContado: efectivoContadoNumerico.value,
      fondoInicial: fondoInicialEfectivo.value,
      denominaciones: denomsPayload,
      notas: notasCierre.value?.trim() || null,
      cierreId: cierreAbierto.value?.id || null
    })
    showSuccess('Cierre de caja guardado correctamente')
    cerrarModalVisible.value = false
    notasCierre.value = ''
    resetDenominations()
    useDenominations.value = false
    efectivoContado.value = 0
    await refetchAll()
  } catch (err) {
    handleError(err, 'No se pudo cerrar la caja')
  } finally {
    isSubmitting.value = false
  }
}

// Impresión de Ticket y PDF
const ticketRef = ref(null)
const printingSnapshot = ref({
  cierre: null,
  resumen: {},
  movimientos: [],
  fecha: ''
})

const buildCurrentSnapshot = () => ({
  cierre: cierreAbierto.value || {
    fecha_cierre: selectedFecha.value,
    status: 'abierto',
    fondo_inicial: fondoInicialEfectivo.value,
    efectivo_esperado: efectivoEsperado.value,
    efectivo_contado: efectivoContadoNumerico.value,
    diferencia: diferenciaActual.value,
    notas: notasCierre.value?.trim() || null,
    closed_by_name: companyStore.displayName
  },
  resumen: {
    ...resumen.value,
    fondo_inicial: fondoInicialEfectivo.value,
    efectivo_esperado: efectivoEsperado.value
  },
  movimientos: movimientos.value,
  fecha: selectedFecha.value
})

const filterMovimientosForCierre = (list, cierreId) => {
  const safeList = Array.isArray(list) ? list : []
  if (!cierreId) return safeList
  const matching = safeList.filter(m => m.cierre_id === cierreId)
  return matching.length > 0 ? matching : safeList
}

const buildHistoricalSnapshot = (item, historicalMovs = []) => {
  const ventasEfectivo = Number(item.ventas_efectivo || 0)
  const ventasTarjeta = Number(item.ventas_tarjeta || 0)
  const ventasTransferencia = Number(item.ventas_transferencia || 0)
  const ventasCredito = Number(item.ventas_credito || 0)
  const ventasOtro = Number(item.ventas_otro || 0)
  return {
    cierre: item,
    resumen: {
      ventas_efectivo: ventasEfectivo,
      ventas_tarjeta: ventasTarjeta,
      ventas_transferencia: ventasTransferencia,
      ventas_credito: ventasCredito,
      ventas_otro: ventasOtro,
      ventas_total: ventasEfectivo + ventasTarjeta + ventasTransferencia + ventasCredito + ventasOtro,
      cantidad_ventas: Number(item.cantidad_ventas || 0),
      total_recibido_efectivo: Number(item.total_recibido_efectivo || 0),
      total_vuelto: Number(item.total_vuelto || 0),
      total_cancelado: Number(item.total_cancelado || 0),
      cantidad_canceladas: Number(item.cantidad_canceladas || 0),
      abonos_efectivo: Number(item.abonos_efectivo || 0),
      abonos_otros: Number(item.abonos_otros || 0),
      apartados_entregados_total: Number(item.apartados_entregados_total || 0),
      ingresos_caja: Number(item.ingresos_caja || 0),
      egresos_caja: Number(item.egresos_caja || 0),
      compras_efectivo: Number(item.compras_efectivo || 0),
      fondo_inicial: Number(item.fondo_inicial || 0),
      efectivo_esperado: Number(item.efectivo_esperado || 0)
    },
    movimientos: filterMovimientosForCierre(historicalMovs, item.id),
    fecha: item.fecha_cierre
  }
}

const resolveHistoricalSnapshot = async (item) => {
  let dayMovs = []
  if (item.fecha_cierre === selectedFecha.value) {
    dayMovs = movimientos.value
  } else if (item.fecha_cierre) {
    try {
      const preview = await getCierrePreview(item.fecha_cierre)
      dayMovs = preview?.movimientos || []
    } catch (err) {
      console.warn('No se pudieron cargar los movimientos históricos del cierre:', err)
    }
  }
  return buildHistoricalSnapshot(item, dayMovs)
}

const triggerTicketPrint = async (snapshot) => {
  printingSnapshot.value = snapshot
  await nextTick()
  if (typeof ticketRef.value?.printTicket === 'function') {
    ticketRef.value.printTicket()
  } else {
    window.print()
  }
}

const handlePrintCurrent = () => triggerTicketPrint(buildCurrentSnapshot())
const handlePrintHistorical = async (item) => {
  try {
    const snap = await resolveHistoricalSnapshot(item)
    await triggerTicketPrint(snap)
  } catch (err) {
    handleError(err, 'No se pudo preparar la impresión del cierre')
  }
}

const handleDownloadCurrentPDF = async () => {
  try {
    const snap = buildCurrentSnapshot()
    await downloadCierreCajaPDF({
      fecha: snap.fecha,
      cierre: snap.cierre,
      resumen: snap.resumen,
      movimientos: snap.movimientos,
      businessName: businessStore.settings?.name || companyStore.currentCompany.name,
      company: companyStore.activeCompanyId
    })
    showSuccess('PDF de cierre descargado')
  } catch (err) {
    handleError(err, 'No se pudo generar el PDF del cierre')
  }
}

const handleDownloadHistoricalPDF = async (item) => {
  try {
    const snap = await resolveHistoricalSnapshot(item)
    await downloadCierreCajaPDF({
      fecha: snap.fecha,
      cierre: snap.cierre,
      resumen: snap.resumen,
      movimientos: snap.movimientos,
      businessName: businessStore.settings?.name || companyStore.currentCompany.name,
      company: companyStore.activeCompanyId
    })
    showSuccess('PDF de cierre descargado')
  } catch (err) {
    handleError(err, 'No se pudo generar el PDF del cierre')
  }
}

onMounted(() => {
  businessStore.fetchSettings()
})
</script>
