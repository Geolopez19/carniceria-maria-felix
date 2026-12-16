<template>
  <div class="max-w-7xl mx-auto flex flex-col gap-6 tabular-nums">
    <!-- Ticket Térmico Imprimible Oculto (teletransportado a body para impresión limpia) -->
    <ReceiptAbonoTicket
      :apartado="printData.apartado"
      :abono="printData.abono"
      :items="printData.items"
      :business="businessStore.settings"
    />

    <!-- Encabezado GL Solutions · Noche y Menta -->
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div class="flex flex-col gap-0.5">
        <span class="text-[12px] font-extrabold uppercase tracking-[0.08em] text-[#23235B]">
          Plan Separe · Cascos y accesorios
        </span>
        <h1 class="text-[28px] md:text-[32px] font-extrabold tracking-[-0.03em] text-[#14153A] m-0">
          Apartados
        </h1>
        <p class="text-[15px] text-[#54587A] m-0">
          Reservas de cascos, control de abonos periódicos y entregas para J&amp;G MotoTech.
        </p>
      </div>

      <!-- Único botón menta de la pantalla principal -->
      <button
        type="button"
        @click="openNuevoApartadoModal"
        class="h-[50px] px-6 rounded-full border-0 bg-[#7FD8BE] text-[#14153A] font-extrabold text-[15px] inline-flex items-center justify-center gap-2 cursor-pointer transition-opacity hover:opacity-90 w-full sm:w-auto"
      >
        <Plus class="w-[18px] h-[18px]" stroke-width="2.8" aria-hidden="true" />
        <span>Nuevo apartado</span>
      </button>
    </div>

    <!-- Tarjetas KPI reales (GL Solutions) -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
      <div class="bg-[#23235B] text-white rounded-[24px] p-5 flex flex-col gap-1 col-span-2 lg:col-span-1">
        <span class="text-[13px] font-semibold text-[#C9CCEB]">Saldo por cobrar</span>
        <span v-if="isInitialLoading" class="gl-sk-dark h-9 w-36 my-0.5"></span>
        <template v-else>
          <span class="text-[28px] sm:text-[30px] font-extrabold tracking-[-0.03em] gl-fade-in">
            {{ isError ? '—' : formatCurrency(stats.saldoPendiente) }}
          </span>
          <span class="text-[12px] text-[#C9CCEB]">
            en {{ stats.activos }} {{ stats.activos === 1 ? 'apartado activo' : 'apartados activos' }}
          </span>
        </template>
      </div>

      <div class="bg-white border border-[#E1E4F0] rounded-[24px] p-5 flex flex-col gap-1">
        <span class="text-[13px] font-semibold text-[#54587A]">Total recaudado</span>
        <span v-if="isInitialLoading" class="gl-sk h-9 w-28 my-0.5"></span>
        <template v-else>
          <span class="text-[24px] sm:text-[30px] font-extrabold tracking-[-0.03em] text-[#17714A] gl-fade-in">
            {{ isError ? '—' : formatCurrency(stats.totalAbonado) }}
          </span>
          <span class="text-[12px] text-[#54587A]">de {{ formatCurrency(stats.totalMonto) }} apartados</span>
        </template>
      </div>

      <div class="bg-white border border-[#E1E4F0] rounded-[24px] p-5 flex flex-col gap-1">
        <span class="text-[13px] font-semibold text-[#54587A]">En pagos / listos</span>
        <span v-if="isInitialLoading" class="gl-sk h-9 w-20 my-0.5"></span>
        <template v-else>
          <span class="text-[26px] sm:text-[30px] font-extrabold tracking-[-0.03em] text-[#14153A] gl-fade-in">
            {{ isError ? '—' : stats.activos }}
          </span>
          <span class="text-[12px] text-[#54587A]">{{ stats.liquidados }} {{ stats.liquidados === 1 ? 'listo para entregar' : 'listos para entregar' }}</span>
        </template>
      </div>

      <div class="bg-white border border-[#E1E4F0] rounded-[24px] p-5 flex flex-col gap-1 col-span-2 lg:col-span-1">
        <span class="text-[13px] font-semibold text-[#54587A]">Total apartados</span>
        <span v-if="isInitialLoading" class="gl-sk h-9 w-20 my-0.5"></span>
        <template v-else>
          <span class="text-[26px] sm:text-[30px] font-extrabold tracking-[-0.03em] text-[#14153A] gl-fade-in">
            {{ isError ? '—' : stats.total }}
          </span>
          <span class="text-[12px] text-[#54587A]">{{ stats.entregados }} {{ stats.entregados === 1 ? 'entregado' : 'entregados' }}</span>
        </template>
      </div>
    </div>

    <QueryBanner
      v-if="isError || isRefreshing"
      :is-error="isError"
      :is-refreshing="isRefreshing"
      error-message="No pudimos cargar los apartados."
      @retry="apartadosQuery.refetch()"
    />

    <!-- Contenedor de lista -->
    <section class="bg-white border border-[#E1E4F0] rounded-[28px] overflow-hidden">
      <!-- Barra de filtros píldora y búsqueda -->
      <div class="px-5 py-4 border-b border-[#EAECF5] flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Filtrar apartados por estado" class="flex flex-wrap items-center gap-1.5">
          <button
            v-for="opt in statusOptions"
            :key="opt.value"
            type="button"
            role="tab"
            :aria-selected="statusFilter === opt.value"
            @click="statusFilter = opt.value"
            class="h-[40px] px-4 rounded-full border-0 text-[13px] font-bold cursor-pointer transition-colors"
            :class="statusFilter === opt.value ? 'bg-[#23235B] text-white' : 'bg-[#F3F5FA] text-[#43476B] hover:text-[#14153A]'"
          >
            {{ opt.shortLabel }}
          </button>
        </div>

        <label class="flex items-center gap-2.5 bg-[#F3F5FA] border border-[#E1E4F0] rounded-full px-4 h-[44px] w-full sm:w-80">
          <Search class="w-4 h-4 text-[#54587A] shrink-0" aria-hidden="true" />
          <input
            v-model="searchQuery"
            type="text"
            placeholder="Buscar por cliente, código o teléfono..."
            aria-label="Buscar apartados"
            class="flex-1 min-w-0 border-0 outline-none bg-transparent text-[14px] text-[#14153A]"
          />
          <button
            v-if="searchQuery"
            type="button"
            @click="searchQuery = ''"
            aria-label="Limpiar búsqueda"
            class="border-0 bg-transparent p-0 text-[#54587A] hover:text-[#14153A] cursor-pointer flex items-center"
          >
            <X class="w-4 h-4" aria-hidden="true" />
          </button>
        </label>
      </div>

      <!-- Skeleton de carga inicial -->
      <div v-if="isInitialLoading" class="p-5 flex flex-col gap-3">
        <div v-for="s in 5" :key="'sk' + s" class="gl-sk h-14 w-full rounded-[16px]"></div>
      </div>

      <template v-else>
        <!-- Vista móvil, tablet y portátil (< xl) -->
        <div class="xl:hidden p-4 flex flex-col gap-3 gl-fade-in">
          <div class="flex items-center justify-between text-[13px] text-[#54587A] px-1">
            <span>{{ countLabel }}</span>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <article
              v-for="r in rowsView"
              :key="r.id"
              class="bg-white border border-[#E1E4F0] rounded-[22px] p-4 flex flex-col justify-between gap-3"
            >
              <div class="flex flex-col gap-2.5">
                <div class="flex items-center justify-between gap-2">
                  <span class="px-2.5 py-1 rounded-full bg-[#E8EAF8] text-[#23235B] font-mono text-[12px] font-extrabold">
                    #{{ r.code }}
                  </span>
                  <span class="px-3 py-1 rounded-full text-[11px] font-extrabold whitespace-nowrap" :class="r.pillClass">
                    {{ r.statusLabel }}
                  </span>
                </div>

                <div class="flex items-center gap-3 min-w-0">
                  <div class="w-10 h-10 rounded-[12px] bg-[#E8EAF8] text-[#23235B] font-extrabold text-[13px] flex items-center justify-center shrink-0">
                    {{ getInitials(r.client) }}
                  </div>
                  <div class="min-w-0">
                    <div class="text-[15px] font-extrabold text-[#14153A] truncate">{{ r.client }}</div>
                    <div class="text-[12px] text-[#54587A] truncate">{{ r.phone || 'Sin teléfono' }}</div>
                  </div>
                </div>

                <div class="bg-[#F3F5FA] rounded-[14px] px-3 py-2 text-[12.5px] text-[#43476B] flex flex-col gap-0.5">
                  <div v-for="(p, i) in r.products.slice(0, 2)" :key="i" class="truncate font-semibold text-[#14153A]" :title="p">{{ p }}</div>
                  <div v-if="r.moreLabel" class="text-[11px] text-[#54587A]">{{ r.moreLabel }}</div>
                </div>

                <div>
                  <div class="flex justify-between gap-2 text-[12px] mb-1.5">
                    <span>
                      <strong class="text-[#14153A]">{{ formatCurrency(r.paid) }}</strong>
                      <span class="text-[#54587A]"> de {{ formatCurrency(r.total) }} · {{ r.pct }}%</span>
                    </span>
                    <span class="font-extrabold whitespace-nowrap" :style="{ color: r.saldoColor }">
                      Saldo {{ formatCurrency(r.saldo) }}
                    </span>
                  </div>
                  <div class="h-2 rounded-full bg-[#E4E7F2] overflow-hidden">
                    <div class="h-full rounded-full transition-all duration-300" :style="{ width: r.pct + '%', background: r.barColor }"></div>
                  </div>
                </div>

                <div class="grid grid-cols-2 gap-2 text-[12px] pt-1">
                  <div>
                    <span class="text-[#54587A] block">Emisión</span>
                    <span class="font-semibold text-[#14153A]">{{ r.issued }}</span>
                  </div>
                  <div>
                    <span class="text-[#54587A] block">Límite</span>
                    <span class="font-semibold text-[#14153A]">{{ r.due }}</span>
                    <span v-if="r.dueHint" class="block text-[11px]" :style="{ color: r.dueColor, fontWeight: r.dueWeight }">{{ r.dueHint }}</span>
                  </div>
                </div>
              </div>

              <div class="flex items-center justify-between gap-1 pt-2.5 border-t border-[#EAECF5]">
                <button
                  v-for="a in r.acts"
                  :key="a.key"
                  type="button"
                  :title="a.label"
                  :aria-label="a.label"
                  @click="a.run"
                  class="flex-1 min-h-[44px] rounded-[12px] border-0 bg-transparent flex items-center justify-center cursor-pointer transition-colors"
                  :class="a.danger ? 'text-[#9B2C1F] hover:bg-[#FDE9E3]' : a.primary ? 'text-[#23235B] bg-[#E8EAF8]/70 hover:bg-[#E8EAF8]' : 'text-[#43476B] hover:bg-[#F3F5FA]'"
                >
                  <component :is="a.iconComp" class="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </article>
          </div>
        </div>

        <!-- Vista escritorio (>= xl) -->
        <div class="hidden xl:block overflow-x-auto gl-fade-in">
          <table class="w-full border-collapse text-[14px]">
            <thead>
              <tr class="border-b border-[#EAECF5] text-left text-[12px] font-bold text-[#54587A]">
                <th class="py-3.5 pl-6 pr-3">Código · Estado</th>
                <th class="py-3.5 px-3">Cliente</th>
                <th class="py-3.5 px-3">Productos</th>
                <th class="py-3.5 px-3 w-52">Progreso de pago</th>
                <th class="py-3.5 px-3 text-right">Saldo</th>
                <th class="py-3.5 px-3">Límite</th>
                <th class="py-3.5 pl-3 pr-6 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#EAECF5]">
              <tr v-for="r in rowsView" :key="r.id" class="hover:bg-[#F3F5FA]/50 transition-colors">
                <td class="py-4 pl-6 pr-3 align-middle">
                  <div class="font-mono font-extrabold text-[13px] text-[#23235B]">#{{ r.code }}</div>
                  <span class="mt-1 inline-block px-2.5 py-0.5 rounded-full text-[11px] font-extrabold whitespace-nowrap" :class="r.pillClass">
                    {{ r.statusLabel }}
                  </span>
                </td>

                <td class="py-4 px-3 align-middle">
                  <div class="flex items-center gap-2.5 min-w-0">
                    <div class="w-9 h-9 rounded-[12px] bg-[#E8EAF8] text-[#23235B] font-extrabold text-[12px] flex items-center justify-center shrink-0">
                      {{ getInitials(r.client) }}
                    </div>
                    <div class="min-w-0">
                      <div class="font-bold text-[#14153A] truncate max-w-[160px]" :title="r.client">{{ r.client }}</div>
                      <div class="text-[12px] text-[#54587A]">{{ r.phone || '—' }}</div>
                    </div>
                  </div>
                </td>

                <td class="py-4 px-3 align-middle max-w-[210px]">
                  <div v-for="(p, i) in r.products.slice(0, 2)" :key="i" class="truncate text-[13px] font-medium text-[#14153A]" :title="p">{{ p }}</div>
                  <div v-if="r.moreLabel" class="text-[11.5px] text-[#54587A]">{{ r.moreLabel }}</div>
                </td>

                <td class="py-4 px-3 align-middle">
                  <div class="flex justify-between gap-2 text-[12px] mb-1.5">
                    <span class="truncate">
                      <strong class="text-[#14153A]">{{ formatCurrency(r.paid) }}</strong>
                      <span class="text-[#54587A]"> de {{ formatCurrency(r.total) }}</span>
                    </span>
                    <span class="font-extrabold text-[#14153A]">{{ r.pct }}%</span>
                  </div>
                  <div class="h-2 rounded-full bg-[#E4E7F2] overflow-hidden">
                    <div class="h-full rounded-full transition-all duration-300" :style="{ width: r.pct + '%', background: r.barColor }"></div>
                  </div>
                </td>

                <td class="py-4 px-3 align-middle text-right font-extrabold whitespace-nowrap" :style="{ color: r.saldoColor }">
                  {{ formatCurrency(r.saldo) }}
                </td>

                <td class="py-4 px-3 align-middle">
                  <div class="font-semibold text-[13px] text-[#14153A]">{{ r.due }}</div>
                  <div v-if="r.dueHint" class="text-[11px] leading-tight" :style="{ color: r.dueColor, fontWeight: r.dueWeight }">{{ r.dueHint }}</div>
                  <div class="text-[11px] text-[#54587A]">Emitido {{ r.issued }}</div>
                </td>

                <td class="py-4 pl-3 pr-6 align-middle text-right">
                  <div class="inline-flex items-center justify-end gap-0.5">
                    <button
                      v-for="a in r.acts"
                      :key="a.key"
                      type="button"
                      :title="a.label"
                      :aria-label="a.label"
                      @click="a.run"
                      class="w-8 h-8 rounded-full border-0 bg-transparent flex items-center justify-center cursor-pointer transition-colors"
                      :class="a.danger ? 'text-[#9B2C1F] hover:bg-[#FDE9E3]' : a.primary ? 'text-[#23235B] bg-[#E8EAF8]/70 hover:bg-[#E8EAF8]' : 'text-[#43476B] hover:bg-[#F3F5FA]'"
                    >
                      <component :is="a.iconComp" class="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Estado vacío -->
        <div v-if="!isError && rowsView.length === 0" class="py-12 px-4 flex flex-col items-center text-center gap-2 border-t border-[#EAECF5] gl-fade-in">
          <div class="w-12 h-12 rounded-[16px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center mb-1">
            <Search class="w-6 h-6" aria-hidden="true" />
          </div>
          <span class="font-extrabold text-[16px] text-[#14153A]">No se encontraron apartados</span>
          <span class="text-[13px] text-[#54587A]">Prueba con otro nombre, código, teléfono o cambia el filtro.</span>
          <button
            type="button"
            @click="clearFilters"
            class="mt-2 h-[44px] px-5 rounded-full border border-[#E1E4F0] bg-white text-[#23235B] font-bold text-[13px] cursor-pointer hover:bg-[#F3F5FA]"
          >
            Limpiar filtros
          </button>
        </div>
      </template>
    </section>

    <!-- MODAL 1: NUEVO / EDITAR APARTADO (GL Solutions · Noche y Menta) -->
    <Dialog
      v-model:visible="nuevoModalVisible"
      modal
      :showHeader="false"
      class="w-full max-w-[95vw] md:max-w-2xl gl-dialog gl-dialog-flush"
    >
      <div class="flex flex-col flex-1 min-h-0 overflow-hidden bg-white text-[#14153A] tabular-nums">
        <div class="shrink-0 px-5 py-4 border-b border-[#EAECF5] flex items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <div class="w-10 h-10 rounded-[12px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center shrink-0">
              <BookmarkCheck class="w-5 h-5" aria-hidden="true" />
            </div>
            <div class="flex flex-col min-w-0">
              <span class="text-[11px] font-bold uppercase tracking-[0.06em] text-[#54587A]">Plan Separe · Cascos y accesorios</span>
              <h2 v-if="isEditMode" class="m-0 text-[18px] font-extrabold text-[#14153A] truncate">
                Editar apartado <span class="text-[#23235B] font-mono">#{{ editingApartado?.codigo_apartado }}</span>
              </h2>
              <h2 v-else class="m-0 text-[18px] font-extrabold text-[#14153A] truncate">
                Nuevo apartado
              </h2>
            </div>
          </div>
          <button
            type="button"
            @click="nuevoModalVisible = false"
            aria-label="Cerrar"
            class="w-11 h-11 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] hover:bg-[#F3F5FA] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X class="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div class="flex-1 min-h-0 overflow-y-auto p-5 flex flex-col gap-5">
          <!-- Cliente -->
          <div class="flex flex-col gap-2.5">
            <span class="text-[13px] font-extrabold text-[#14153A]">Cliente</span>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div class="flex flex-col gap-1">
                <label for="apt_cli_name" class="text-[12.5px] font-bold text-[#54587A]">
                  {{ isEditMode ? 'Nombre' : 'Nombre completo *' }}
                </label>
                <input
                  id="apt_cli_name"
                  v-model="nuevoForm.customerName"
                  type="text"
                  placeholder="Nombre completo del cliente"
                  class="h-[46px] px-3.5 rounded-[14px] border border-[#E1E4F0] bg-white text-[14px] font-semibold text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
                />
              </div>
              <div class="flex flex-col gap-1">
                <label for="apt_cli_phone" class="text-[12.5px] font-bold text-[#54587A]">Teléfono / WhatsApp</label>
                <input
                  id="apt_cli_phone"
                  v-model="nuevoForm.customerPhone"
                  type="text"
                  placeholder="8888-8888"
                  class="h-[46px] px-3.5 rounded-[14px] border border-[#E1E4F0] bg-white text-[14px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
                />
              </div>
            </div>
          </div>

          <!-- Productos -->
          <div class="flex flex-col gap-2.5 pt-4 border-t border-[#EAECF5]">
            <div class="flex items-baseline justify-between gap-2">
              <span class="text-[13px] font-extrabold text-[#14153A]">Productos a apartar ({{ nuevoForm.items.length }})</span>
              <span v-if="nuevoForm.items.length > 0" class="text-[12px] text-[#54587A] hidden sm:inline">Puedes ajustar el precio unitario si aplica</span>
            </div>

            <div class="flex gap-2">
              <Select
                v-model="selectedProduct"
                :options="productosList"
                optionLabel="nombre"
                filter
                placeholder="Buscar casco o accesorio por nombre o código..."
                class="gl-select flex-1 min-w-0"
              >
                <template #option="{ option }">
                  <div class="flex justify-between items-center w-full gap-3">
                    <div class="min-w-0">
                      <span class="font-bold text-[13px] text-[#14153A]">{{ option.nombre }}</span>
                      <span v-if="option.talla" class="text-[11px] text-[#43476B] ml-2 bg-[#F3F5FA] px-2 py-0.5 rounded-full">
                        Talla: {{ option.talla }}
                      </span>
                    </div>
                    <span class="font-extrabold text-[12px] text-[#23235B] whitespace-nowrap">
                      {{ formatCurrency(option.precio || option.precio_taller || 0) }}
                    </span>
                  </div>
                </template>
              </Select>
              <button
                type="button"
                :disabled="!selectedProduct"
                @click="addItemToNuevo"
                class="h-[46px] px-4 rounded-full border-0 bg-[#23235B] text-white font-bold text-[13px] cursor-pointer inline-flex items-center gap-1.5 shrink-0 disabled:opacity-40"
              >
                <Plus class="w-4 h-4" aria-hidden="true" />
                <span>Agregar</span>
              </button>
            </div>

            <div v-if="nuevoForm.items.length === 0" class="p-4 border border-dashed border-[#C9CCEB] rounded-[16px] text-center text-[13px] text-[#54587A]">
              Aún no hay productos. Selecciona uno del inventario y pulsa Agregar.
            </div>
            <div v-else class="border border-[#E1E4F0] rounded-[18px] overflow-hidden">
              <div class="hidden sm:grid grid-cols-[minmax(0,1fr)_64px_115px_100px_36px] gap-2 items-center px-3.5 py-2 bg-[#F3F5FA] text-[11px] font-bold text-[#54587A]">
                <span>Descripción</span>
                <span class="text-center">Cant</span>
                <span>Precio unit.</span>
                <span class="text-right">Subtotal</span>
                <span></span>
              </div>
              <div class="divide-y divide-[#EAECF5]">
                <div
                  v-for="(item, idx) in nuevoForm.items"
                  :key="idx"
                  class="grid grid-cols-[68px_minmax(0,1fr)_auto_36px] sm:grid-cols-[minmax(0,1fr)_64px_115px_100px_36px] gap-2 items-center p-2.5 sm:px-3.5"
                >
                  <input
                    v-model="item.product_name"
                    type="text"
                    placeholder="Nombre / detalle"
                    class="col-span-full sm:col-span-1 h-[40px] px-3 rounded-[12px] border border-[#E1E4F0] bg-white text-[13px] font-semibold text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
                  />
                  <input
                    v-model.number="item.qty"
                    type="number"
                    min="1"
                    step="1"
                    aria-label="Cantidad"
                    class="h-[40px] px-2 rounded-[12px] border border-[#E1E4F0] bg-white text-[13px] font-bold text-center text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
                  />
                  <input
                    v-model.number="item.unit_price"
                    type="number"
                    min="0"
                    step="0.01"
                    aria-label="Precio unitario"
                    class="h-[40px] px-2.5 rounded-[12px] border border-[#E1E4F0] bg-white text-[13px] font-bold text-right text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
                  />
                  <span class="text-right font-extrabold text-[13px] text-[#14153A] whitespace-nowrap">
                    {{ formatCurrency((item.qty || 1) * (item.unit_price || 0)) }}
                  </span>
                  <button
                    type="button"
                    @click="removeItemFromNuevo(idx)"
                    title="Eliminar producto"
                    aria-label="Eliminar producto"
                    class="w-9 h-9 rounded-full border-0 bg-transparent hover:bg-[#FDE9E3] text-[#9B2C1F] flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 class="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          <!-- Resumen de pago -->
          <div class="flex flex-col gap-2.5 pt-4 border-t border-[#EAECF5]">
            <span class="text-[13px] font-extrabold text-[#14153A]">Resumen de pago</span>
            <div class="bg-[#F3F5FA] border border-[#E1E4F0] rounded-[18px] overflow-hidden">
              <div class="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#EAECF5]">
                <div class="p-3.5">
                  <span class="text-[11px] font-bold text-[#54587A] block">Total del apartado</span>
                  <span class="text-[20px] font-extrabold text-[#14153A]">{{ formatCurrency(nuevoTotal) }}</span>
                </div>

                <div v-if="isEditMode" class="p-3.5">
                  <span class="text-[11px] font-bold text-[#54587A] block">Abonado a la fecha</span>
                  <span class="text-[20px] font-extrabold text-[#17714A]">{{ formatCurrency(editingApartado?.total_abonado || 0) }}</span>
                </div>
                <label v-else class="p-3.5 flex flex-col gap-1">
                  <span class="text-[11px] font-bold text-[#54587A]">Prima / abono inicial</span>
                  <div class="relative flex items-center">
                    <span class="absolute left-3 text-[13px] font-bold text-[#54587A]">C$</span>
                    <input
                      v-model.number="nuevoForm.primaMonto"
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="0.00"
                      class="w-full h-[40px] pl-8 pr-3 rounded-[12px] border border-[#E1E4F0] bg-white text-[14px] font-extrabold text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
                    />
                  </div>
                </label>

                <div class="p-3.5">
                  <span class="text-[11px] font-bold text-[#54587A] block">Saldo restante</span>
                  <span class="text-[20px] font-extrabold text-[#23235B]">{{ formatCurrency(nuevoSaldoRestante) }}</span>
                </div>
              </div>

              <div v-if="isEditMode" class="px-3.5 pb-3 flex items-center gap-2.5">
                <div class="h-2 rounded-full bg-[#E4E7F2] flex-1 overflow-hidden">
                  <div class="h-full rounded-full bg-[#23235B]" :style="{ width: editPct + '%' }"></div>
                </div>
                <span class="text-[12px] font-bold text-[#14153A]">{{ editPct }}% pagado</span>
              </div>
            </div>

            <span v-if="isEditMode && nuevoTotal < Number(editingApartado?.total_abonado || 0)" class="text-[12px] font-bold text-[#9B2C1F]">
              El total del apartado no puede ser menor que lo ya abonado.
            </span>
            <span v-if="!isEditMode && primaExcede" class="text-[12px] font-bold text-[#9B2C1F]">
              La prima no puede superar el total del apartado.
            </span>
          </div>

          <!-- Plazo y método -->
          <div class="flex flex-col gap-3 pt-4 border-t border-[#EAECF5]">
            <span class="text-[13px] font-extrabold text-[#14153A]">{{ isEditMode ? 'Plazo' : 'Plazo y método' }}</span>
            <div class="grid grid-cols-2 gap-3" :class="isEditMode ? 'sm:grid-cols-3' : 'sm:grid-cols-4'">
              <label class="flex flex-col gap-1">
                <span class="text-[12px] font-bold text-[#54587A]">Fecha emisión</span>
                <input v-model="nuevoForm.fechaEmision" type="date" class="h-[44px] px-3 rounded-[14px] border border-[#E1E4F0] bg-white text-[13px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]" />
              </label>
              <label class="flex flex-col gap-1">
                <span class="text-[12px] font-bold text-[#14153A]">Fecha límite</span>
                <input v-model="nuevoForm.fechaLimite" type="date" class="h-[44px] px-3 rounded-[14px] border border-[#E1E4F0] bg-white text-[13px] font-bold text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]" />
              </label>
              <label class="flex flex-col gap-1">
                <span class="text-[12px] font-bold text-[#54587A]">Plazos</span>
                <input v-model.number="nuevoForm.numeroPlazos" type="number" min="1" max="12" placeholder="3" class="h-[44px] px-3 rounded-[14px] border border-[#E1E4F0] bg-white text-[13px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]" />
              </label>
              <label v-if="!isEditMode" class="flex flex-col gap-1">
                <span class="text-[12px] font-bold text-[#54587A]">Método de prima</span>
                <select v-model="nuevoForm.paymentMethod" class="h-[44px] px-3 rounded-[14px] border border-[#E1E4F0] bg-white text-[13px] font-semibold text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]">
                  <option v-for="o in paymentOptions" :key="o.value" :value="o.value">{{ o.label }}</option>
                </select>
              </label>
            </div>

            <label v-if="isEditMode" class="flex flex-col gap-1">
              <span class="text-[12px] font-bold text-[#54587A]">Observaciones</span>
              <input v-model="nuevoForm.notas" type="text" placeholder="Notas adicionales..." class="h-[44px] px-3.5 rounded-[14px] border border-[#E1E4F0] bg-white text-[13px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]" />
            </label>

            <div v-if="nuevoForm.numeroPlazos > 0 && nuevoTotal > 0" class="flex items-center gap-3 p-3.5 rounded-[16px] bg-[#E8EAF8] border border-[#C9CCEB]">
              <Info class="w-5 h-5 text-[#23235B] shrink-0" aria-hidden="true" />
              <div class="flex flex-col min-w-0">
                <span class="text-[13px] font-bold text-[#14153A]">Cuota sugerida por plazo ({{ nuevoForm.numeroPlazos }} plazos)</span>
                <span class="text-[11.5px] text-[#43476B]">Dividido equitativamente entre los plazos acordados</span>
              </div>
              <span class="ml-auto text-[16px] font-extrabold text-[#23235B] whitespace-nowrap">
                {{ formatCurrency((nuevoTotal - (nuevoForm.primaMonto || 0)) / Math.max(1, (nuevoForm.primaMonto > 0 ? (nuevoForm.numeroPlazos - 1) : (nuevoForm.numeroPlazos || 1)))) }}
              </span>
            </div>
          </div>
        </div>

        <div class="shrink-0 px-5 py-3.5 border-t border-[#EAECF5] bg-white flex flex-wrap items-center justify-end gap-2.5">
          <span v-if="!isEditMode && nuevoHint" class="text-[12px] text-[#54587A] mr-auto">{{ nuevoHint }}</span>
          <button
            type="button"
            @click="nuevoModalVisible = false"
            class="h-[46px] px-5 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] font-bold text-[14px] cursor-pointer hover:bg-[#F3F5FA]"
          >
            Cancelar
          </button>
          <button
            type="button"
            :disabled="isSaving || nuevoForm.items.length === 0 || !nuevoForm.customerName || nuevoTotal <= 0 || (!isEditMode && primaExcede)"
            @click="handleGuardarApartado"
            class="h-[46px] px-6 rounded-full border-0 bg-[#7FD8BE] text-[#14153A] font-extrabold text-[14px] cursor-pointer inline-flex items-center gap-2 hover:opacity-90 disabled:opacity-50"
          >
            <i v-if="isSaving" class="pi pi-spin pi-spinner text-xs" aria-hidden="true"></i>
            <span>{{ isEditMode ? 'Guardar cambios' : 'Crear apartado' }}</span>
          </button>
        </div>
      </div>
    </Dialog>

    <!-- MODAL 2: REGISTRAR ABONO (GL Solutions · Noche y Menta) -->
    <Dialog
      v-model:visible="abonoModalVisible"
      modal
      :showHeader="false"
      class="w-full max-w-[94vw] md:max-w-lg gl-dialog gl-dialog-flush"
    >
      <div class="flex flex-col flex-1 min-h-0 overflow-hidden bg-white text-[#14153A] tabular-nums" v-if="selectedApartado">
        <div class="shrink-0 px-5 py-4 border-b border-[#EAECF5] flex items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <div class="w-10 h-10 rounded-[12px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center shrink-0">
              <Banknote class="w-5 h-5" aria-hidden="true" />
            </div>
            <div class="min-w-0">
              <span class="text-[11px] font-bold uppercase tracking-[0.06em] text-[#54587A] block">Plan Separe</span>
              <h2 class="m-0 text-[18px] font-extrabold text-[#14153A] truncate">Registrar abono</h2>
            </div>
          </div>
          <button
            type="button"
            @click="abonoModalVisible = false"
            aria-label="Cerrar"
            class="w-11 h-11 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] hover:bg-[#F3F5FA] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X class="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div class="flex-1 min-h-0 overflow-y-auto p-5 flex flex-col gap-4">
          <div class="bg-[#F3F5FA] border border-[#E1E4F0] rounded-[18px] p-4 flex flex-col gap-2.5">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[15px] font-extrabold text-[#14153A] truncate">{{ selectedApartado.customer_name }}</span>
              <span class="px-2.5 py-0.5 rounded-full bg-white border border-[#E1E4F0] font-mono text-[12px] font-bold text-[#23235B]">
                #{{ selectedApartado.codigo_apartado }}
              </span>
            </div>
            <div class="flex items-baseline justify-between">
              <span class="text-[13px] text-[#54587A]">Saldo pendiente</span>
              <span class="text-[22px] font-extrabold text-[#23235B]">{{ formatCurrency(selectedApartado.saldo_pendiente) }}</span>
            </div>
            <div class="flex items-center gap-2.5">
              <div class="h-2 rounded-full bg-[#E4E7F2] flex-1 overflow-hidden relative">
                <div class="absolute inset-y-0 left-0 bg-[#C9CCEB] transition-all" :style="{ width: abonoPct.after + '%' }"></div>
                <div class="absolute inset-y-0 left-0 bg-[#23235B] transition-all" :style="{ width: abonoPct.now + '%' }"></div>
              </div>
              <span class="text-[12px] text-[#54587A] whitespace-nowrap">
                {{ abonoPct.now }}% → <strong class="text-[#14153A]">{{ abonoPct.after }}%</strong>
              </span>
            </div>
          </div>

          <div class="flex flex-col gap-1.5">
            <label for="abono_monto" class="text-[14px] font-bold text-[#14153A]">Monto a abonar (C$)</label>
            <div class="relative flex items-center">
              <span class="absolute left-3.5 text-[15px] font-bold text-[#54587A]">C$</span>
              <input
                id="abono_monto"
                v-model.number="abonoForm.monto"
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                class="w-full h-[52px] pl-10 pr-4 rounded-[16px] border border-[#E1E4F0] bg-white text-[20px] font-extrabold text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
              />
            </div>
            <span v-if="abonoExcede" class="text-[12px] font-bold text-[#9B2C1F]">
              El abono no puede superar el saldo pendiente ({{ formatCurrency(selectedApartado.saldo_pendiente) }}).
            </span>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <label class="flex flex-col gap-1.5">
              <span class="text-[13px] font-bold text-[#14153A]">Fecha del abono</span>
              <input v-model="abonoForm.fechaAbono" type="date" class="h-[46px] px-3.5 rounded-[14px] border border-[#E1E4F0] bg-white text-[14px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]" />
            </label>
            <label class="flex flex-col gap-1.5">
              <span class="text-[13px] font-bold text-[#14153A]">Método de pago</span>
              <select v-model="abonoForm.paymentMethod" class="h-[46px] px-3.5 rounded-[14px] border border-[#E1E4F0] bg-white text-[14px] font-semibold text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]">
                <option v-for="o in paymentOptions" :key="o.value" :value="o.value">{{ o.label }}</option>
              </select>
            </label>
          </div>

          <div v-if="abonoForm.paymentMethod === 'efectivo'" class="flex flex-col gap-1.5">
            <label for="abono_recibido" class="text-[13px] font-bold text-[#14153A]">
              Efectivo entregado por el cliente
            </label>
            <div class="relative flex items-center">
              <span class="absolute left-3.5 text-[14px] font-bold text-[#54587A]">C$</span>
              <input
                id="abono_recibido"
                v-model.number="abonoForm.amountReceived"
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                class="w-full h-[46px] pl-10 pr-3.5 rounded-[14px] border border-[#E1E4F0] bg-white text-[15px] font-bold text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
              />
            </div>
            <span v-if="abonoForm.amountReceived > 0 && abonoForm.amountReceived < (abonoForm.monto || 0)" class="text-[12px] font-bold text-[#9B2C1F]">
              El monto entregado es menor que el abono.
            </span>
          </div>

          <div class="border border-[#E1E4F0] rounded-[18px] overflow-hidden divide-y divide-[#EAECF5]">
            <div v-if="abonoForm.paymentMethod === 'efectivo' && abonoForm.amountReceived > abonoForm.monto" class="flex justify-between items-baseline px-4 py-3 bg-[#E3F6EC] text-[#17714A]">
              <span class="text-[13px] font-bold">Vuelto a entregar</span>
              <span class="text-[16px] font-extrabold">{{ formatCurrency(abonoForm.amountReceived - abonoForm.monto) }}</span>
            </div>
            <div class="flex justify-between items-baseline px-4 py-3.5 bg-[#F3F5FA]">
              <span class="text-[14px] font-bold text-[#14153A]">Nuevo saldo restante</span>
              <span class="text-[20px] font-extrabold text-[#14153A]">{{ formatCurrency(Math.max(0, selectedApartado.saldo_pendiente - (abonoForm.monto || 0))) }}</span>
            </div>
          </div>
        </div>

        <div class="shrink-0 px-5 py-3.5 border-t border-[#EAECF5] bg-white flex justify-end gap-2.5">
          <button
            type="button"
            @click="abonoModalVisible = false"
            class="h-[46px] px-5 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] font-bold text-[14px] cursor-pointer hover:bg-[#F3F5FA]"
          >
            Cancelar
          </button>
          <button
            type="button"
            :disabled="isSaving || !abonoForm.monto || abonoForm.monto <= 0 || abonoExcede"
            @click="handleGuardarAbono"
            class="h-[46px] px-6 rounded-full border-0 bg-[#7FD8BE] text-[#14153A] font-extrabold text-[14px] cursor-pointer inline-flex items-center gap-2 hover:opacity-90 disabled:opacity-50"
          >
            <i v-if="isSaving" class="pi pi-spin pi-spinner text-xs" aria-hidden="true"></i>
            <Printer v-else class="w-4 h-4" aria-hidden="true" />
            <span>Confirmar e imprimir</span>
          </button>
        </div>
      </div>
    </Dialog>

    <!-- MODAL 3: DETALLE E HISTORIAL DE ABONOS (GL Solutions · Noche y Menta) -->
    <Dialog
      v-model:visible="detalleModalVisible"
      modal
      :showHeader="false"
      class="w-full max-w-[94vw] md:max-w-xl gl-dialog gl-dialog-flush"
    >
      <div class="flex flex-col flex-1 min-h-0 overflow-hidden bg-white text-[#14153A] tabular-nums" v-if="selectedApartado">
        <div class="shrink-0 px-5 py-4 border-b border-[#EAECF5] flex items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <div class="w-10 h-10 rounded-[12px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center shrink-0">
              <Eye class="w-5 h-5" aria-hidden="true" />
            </div>
            <div class="min-w-0">
              <span class="text-[11px] font-bold uppercase tracking-[0.06em] text-[#54587A] block">Plan Separe</span>
              <h2 class="m-0 text-[18px] font-extrabold text-[#14153A] truncate">Detalle e historial de abonos</h2>
            </div>
          </div>
          <button
            type="button"
            @click="detalleModalVisible = false"
            aria-label="Cerrar"
            class="w-11 h-11 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] hover:bg-[#F3F5FA] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X class="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div class="flex-1 min-h-0 overflow-y-auto p-5 flex flex-col gap-4">
          <div class="bg-[#F3F5FA] border border-[#E1E4F0] rounded-[20px] overflow-hidden">
            <div class="p-4 flex items-start justify-between gap-3">
              <div class="min-w-0">
                <span class="text-[16px] font-extrabold text-[#14153A] block truncate">{{ selectedApartado.customer_name }}</span>
                <span class="text-[12px] text-[#54587A]">
                  <strong class="text-[#23235B] font-mono">#{{ selectedApartado.codigo_apartado }}</strong> · Creado el {{ formatDateOnly(selectedApartado.created_at) }}
                </span>
              </div>
              <span class="px-3 py-1 rounded-full text-[11px] font-extrabold whitespace-nowrap" :class="statusPillClass(selectedApartado.status)">
                {{ getStatusLabel(selectedApartado.status) }}
              </span>
            </div>

            <div class="grid grid-cols-3 border-t border-[#EAECF5] divide-x divide-[#EAECF5] bg-white">
              <div class="p-3.5">
                <span class="text-[11px] font-bold text-[#54587A] block">Total</span>
                <span class="text-[15px] font-extrabold text-[#14153A]">{{ formatCurrency(selectedApartado.total) }}</span>
              </div>
              <div class="p-3.5">
                <span class="text-[11px] font-bold text-[#54587A] block">{{ selectedApartado.status === 'cancelado' ? 'Reembolsado' : 'Pagado' }}</span>
                <span class="text-[15px] font-extrabold text-[#17714A]">{{ formatCurrency(selectedApartado.status === 'cancelado' ? 0 : selectedApartado.total_abonado) }}</span>
              </div>
              <div class="p-3.5">
                <span class="text-[11px] font-bold text-[#54587A] block">Saldo</span>
                <span class="text-[15px] font-extrabold text-[#23235B]">{{ formatCurrency(selectedApartado.status === 'cancelado' ? 0 : selectedApartado.saldo_pendiente) }}</span>
              </div>
            </div>

            <div class="px-4 py-2.5 bg-white border-t border-[#EAECF5] flex items-center gap-2.5">
              <div class="h-2 rounded-full bg-[#E4E7F2] flex-1 overflow-hidden">
                <div class="h-full rounded-full transition-all" :style="{ width: detallePct + '%', background: detallePct >= 100 ? '#17714A' : '#23235B' }"></div>
              </div>
              <span class="text-[12px] font-bold text-[#14153A]">{{ detallePct }}% pagado</span>
            </div>
          </div>

          <div class="flex flex-col gap-2">
            <span class="text-[13px] font-extrabold text-[#14153A]">Historial de pagos realizados</span>
            <div class="border border-[#E1E4F0] rounded-[18px] overflow-hidden">
              <div class="grid grid-cols-[minmax(0,1fr)_96px_96px_76px] gap-2 items-center px-3.5 py-2 bg-[#F3F5FA] text-[11px] font-bold text-[#54587A]">
                <span>Abono</span>
                <span class="text-right">Monto</span>
                <span class="text-right">Saldo</span>
                <span></span>
              </div>
              <div class="max-h-60 overflow-y-auto divide-y divide-[#EAECF5]">
                <div
                  v-for="abono in selectedApartado.abonos"
                  :key="abono.id"
                  class="grid grid-cols-[minmax(0,1fr)_96px_96px_76px] gap-2 items-center px-3.5 py-3 hover:bg-[#F3F5FA]/60"
                >
                  <div class="min-w-0">
                    <span class="font-extrabold text-[13px] text-[#14153A] block">Abono #{{ abono.numero_abono }}</span>
                    <span class="text-[11.5px] text-[#54587A] truncate block">{{ formatDate(abono.created_at) }} · {{ abono.payment_method }}</span>
                  </div>
                  <span class="text-right font-extrabold text-[14px] text-[#14153A]">{{ formatCurrency(abono.monto) }}</span>
                  <span class="text-right text-[13px] text-[#54587A]">{{ formatCurrency(abono.saldo_nuevo) }}</span>
                  <div class="flex justify-end gap-1">
                    <button
                      type="button"
                      title="Descargar imagen del abono"
                      aria-label="Descargar imagen del abono"
                      @click="descargarComprobanteImagen(selectedApartado, abono)"
                      class="w-8 h-8 rounded-full border-0 bg-transparent hover:bg-[#E8EAF8] text-[#23235B] flex items-center justify-center cursor-pointer"
                    >
                      <ImageIcon class="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      title="Imprimir abono"
                      aria-label="Imprimir abono"
                      @click="imprimirAbono(selectedApartado, abono)"
                      class="w-8 h-8 rounded-full border-0 bg-transparent hover:bg-[#F3F5FA] text-[#43476B] flex items-center justify-center cursor-pointer"
                    >
                      <Printer class="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <div v-if="!selectedApartado.abonos || selectedApartado.abonos.length === 0" class="py-6 text-center text-[13px] text-[#54587A]">
                  No hay abonos registrados.
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="shrink-0 px-5 py-3.5 border-t border-[#EAECF5] bg-white flex flex-wrap items-center gap-2">
          <button
            type="button"
            @click="compartirWhatsApp(selectedApartado)"
            class="h-[44px] px-4 rounded-full border border-[#E1E4F0] bg-white text-[#17714A] font-bold text-[13px] cursor-pointer inline-flex items-center gap-1.5 hover:bg-[#E3F6EC]"
          >
            <MessageCircle class="w-4 h-4" aria-hidden="true" />
            <span>WhatsApp</span>
          </button>
          <button
            type="button"
            @click="descargarComprobanteImagen(selectedApartado)"
            class="h-[44px] px-4 rounded-full border border-[#E1E4F0] bg-white text-[#23235B] font-bold text-[13px] cursor-pointer inline-flex items-center gap-1.5 hover:bg-[#F3F5FA]"
          >
            <ImageIcon class="w-4 h-4" aria-hidden="true" />
            <span>Imagen PNG</span>
          </button>
          <button
            type="button"
            @click="detalleModalVisible = false"
            class="h-[44px] px-4 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] font-bold text-[13px] cursor-pointer hover:bg-[#F3F5FA] sm:ml-auto"
          >
            Cerrar
          </button>
          <button
            type="button"
            @click="imprimirComprobante(selectedApartado)"
            class="h-[44px] px-5 rounded-full border-0 bg-[#7FD8BE] text-[#14153A] font-extrabold text-[13px] cursor-pointer inline-flex items-center gap-1.5 hover:opacity-90"
          >
            <Printer class="w-4 h-4" aria-hidden="true" />
            <span>Imprimir ticket</span>
          </button>
        </div>
      </div>
    </Dialog>

    <!-- MODAL 4: DEVOLUCIÓN COMPLETA DE APARTADO (GL Solutions · Noche y Menta) -->
    <Dialog
      v-model:visible="devolucionModalVisible"
      header="Devolución completa de apartado"
      modal
      class="w-full max-w-[94vw] md:max-w-lg gl-dialog"
    >
      <div v-if="devolucionApartado" class="flex flex-col gap-4 tabular-nums">
        <div class="bg-[#FDE9E3] border border-[#F5C2B4] rounded-[18px] p-4 flex flex-col gap-1.5">
          <div class="flex items-center gap-2 text-[#9B2C1F] font-extrabold text-[14px]">
            <AlertTriangle class="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>¿Procesar devolución de #{{ devolucionApartado.codigo_apartado }}?</span>
          </div>
          <p class="m-0 text-[12.5px] text-[#9B2C1F]">
            Los cascos y accesorios apartados se reincorporarán automáticamente al stock del inventario.
          </p>
          <div v-if="devolucionApartado.status === 'entregado'" class="mt-1 pt-2 border-t border-[#F5C2B4] text-[12px] text-[#8A4B00] font-bold flex items-center gap-1.5">
            <Package class="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Figura como ENTREGADO: el cliente devuelve los productos físicos y se anulará la venta vinculada.</span>
          </div>
        </div>

        <div class="bg-[#F3F5FA] border border-[#E1E4F0] rounded-[18px] p-4 flex flex-col gap-2 text-[13px]">
          <div class="flex justify-between">
            <span class="text-[#54587A]">Cliente</span>
            <span class="font-extrabold text-[#14153A]">{{ devolucionApartado.customer_name }}</span>
          </div>
          <div class="flex justify-between">
            <span class="text-[#54587A]">Total del apartado</span>
            <span class="font-bold text-[#14153A]">{{ formatCurrency(devolucionApartado.total) }}</span>
          </div>
          <div class="flex justify-between items-center border-t border-[#EAECF5] pt-2">
            <span class="font-extrabold text-[#14153A]">Dinero a reembolsar</span>
            <span class="font-extrabold text-[17px] text-[#17714A]">
              {{ formatCurrency(devolucionApartado.total_abonado) }}
            </span>
          </div>
        </div>

        <div class="flex flex-col gap-1.5">
          <span class="text-[13px] font-bold text-[#14153A]">Productos que reingresan al stock</span>
          <div class="bg-[#F3F5FA] border border-[#E1E4F0] rounded-[16px] p-2.5 flex flex-col gap-1.5 max-h-36 overflow-y-auto">
            <div
              v-for="it in (devolucionApartado.items || [])"
              :key="it.id || it.product_id"
              class="flex justify-between items-center text-[12.5px] bg-white px-3 py-2 rounded-[12px] border border-[#EAECF5]"
            >
              <span class="font-bold text-[#14153A] truncate pr-2">{{ it.product_name }}</span>
              <span class="font-extrabold text-[#17714A] bg-[#E3F6EC] px-2.5 py-0.5 rounded-full text-[11px] shrink-0">
                +{{ it.qty }} al stock
              </span>
            </div>
            <div v-if="!devolucionApartado.items || devolucionApartado.items.length === 0" class="text-[12px] text-[#54587A] px-2 py-1">
              Casco / accesorio registrado
            </div>
          </div>
        </div>

        <div class="flex flex-col gap-2">
          <label for="dev_motivo" class="text-[13px] font-bold text-[#14153A]">Motivo de la devolución</label>
          <Select
            id="dev_motivo"
            v-model="devolucionMotivoPreset"
            :options="motivosDevolucionOptions"
            optionLabel="label"
            optionValue="value"
            class="w-full gl-select"
          />
          <input
            v-if="devolucionMotivoPreset === 'otro'"
            v-model="devolucionMotivoCustom"
            type="text"
            placeholder="Escribe el motivo de la devolución..."
            class="h-[44px] px-3.5 rounded-[14px] border border-[#E1E4F0] bg-white text-[13px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
          />
        </div>
      </div>

      <template #footer>
        <div class="flex justify-end gap-2.5 w-full">
          <button
            type="button"
            @click="devolucionModalVisible = false"
            class="h-[46px] px-5 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] font-bold text-[14px] cursor-pointer hover:bg-[#F3F5FA]"
          >
            Cancelar
          </button>
          <button
            type="button"
            :disabled="isSaving"
            @click="handleEjecutarDevolucion"
            class="h-[46px] px-6 rounded-full border-0 bg-[#9B2C1F] text-white font-bold text-[14px] cursor-pointer inline-flex items-center gap-2 hover:opacity-90 disabled:opacity-60"
          >
            <i v-if="isSaving" class="pi pi-spin pi-spinner text-xs" aria-hidden="true"></i>
            <RotateCcw v-else class="w-4 h-4" aria-hidden="true" />
            <span>Confirmar devolución</span>
          </button>
        </div>
      </template>
    </Dialog>

    <!-- Confirm Dialog -->
    <ConfirmDialog></ConfirmDialog>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { useQuery, useQueryClient, keepPreviousData } from '@tanstack/vue-query'
import { resolveQueryState, isAbortError } from '../composables/useQueryState'
import QueryBanner from '../components/common/QueryBanner.vue'
import { 
  listApartados, 
  crearApartado, 
  actualizarApartado, 
  registrarAbono, 
  cancelarApartado, 
  marcarEntregado,
  extractPlazos,
  cleanNotas
} from '../services/apartados'
import { getProductos } from '../services/productos'
import { formatCurrency } from '../utils/calculations'
import { handleError, showSuccess, showWarning } from '../utils/errorHandler'
import { useBusinessStore } from '../stores/businessStore'
import { useCompanyStore } from '../stores/companyStore'
import { useConfirm } from 'primevue/useconfirm'
import {
  Plus,
  Search,
  X,
  BookmarkCheck,
  Trash2,
  Info,
  Banknote,
  Printer,
  Eye,
  Image as ImageIcon,
  MessageCircle,
  Pencil,
  PlusCircle,
  CheckCircle2,
  RotateCcw,
  AlertTriangle,
  Package
} from 'lucide-vue-next'

import Dialog from 'primevue/dialog'
import Select from 'primevue/select'
import ConfirmDialog from 'primevue/confirmdialog'
import ReceiptAbonoTicket from '../components/sales/ReceiptAbonoTicket.vue'
import { downloadApartadoVoucherPNG } from '../utils/downloadImage'
import { formatDateTime, formatDateOnly as formatDateOnlyHelper, getLocalDateString } from '../utils/dateUtils'

const businessStore = useBusinessStore()
const companyStore = useCompanyStore()
const router = useRouter()
const queryClient = useQueryClient()
const confirm = useConfirm()

const productosList = ref([])
const isSaving = ref(false)

const searchQuery = ref('')
const statusFilter = ref('all')

const statusOptions = [
  { label: 'Todos', shortLabel: 'Todos', value: 'all' },
  { label: 'Activos', shortLabel: 'Activos', value: 'activo' },
  { label: 'Liquidados (Listos para entregar)', shortLabel: 'Liquidados', value: 'liquidado' },
  { label: 'Entregados', shortLabel: 'Entregados', value: 'entregado' },
  { label: 'Cancelados', shortLabel: 'Cancelados', value: 'cancelado' }
]

const paymentOptions = [
  { label: 'Efectivo', value: 'efectivo' },
  { label: 'Tarjeta', value: 'tarjeta' },
  { label: 'Transferencia', value: 'transferencia' }
]

// Modal Nuevo / Editar
const nuevoModalVisible = ref(false)
const isEditMode = ref(false)
const editingApartado = ref(null)
const selectedProduct = ref(null)
const nuevoForm = ref({
  customerName: '',
  customerPhone: '',
  fechaEmision: '',
  fechaLimite: '',
  numeroPlazos: 3,
  paymentMethod: 'efectivo',
  primaMonto: 0,
  notas: '',
  items: []
})

// Modal Abono
const abonoModalVisible = ref(false)
const selectedApartado = ref(null)
const abonoForm = ref({
  monto: 0,
  paymentMethod: 'efectivo',
  amountReceived: 0,
  fechaAbono: ''
})

// Modal Detalle
const detalleModalVisible = ref(false)

// Modal Devolución Completa
const devolucionModalVisible = ref(false)
const devolucionApartado = ref(null)
const devolucionMotivoPreset = ref('Desistimiento / Cancelación voluntaria del cliente')
const devolucionMotivoCustom = ref('')

const motivosDevolucionOptions = [
  { label: 'Desistimiento / Cancelación voluntaria del cliente', value: 'Desistimiento / Cancelación voluntaria del cliente' },
  { label: 'Cliente no pudo continuar con los pagos', value: 'Cliente no pudo continuar con los pagos' },
  { label: 'Cambio de opinión / Solicitó reembolso', value: 'Cambio de opinión / Solicitó reembolso' },
  { label: 'Vencimiento de fecha límite de apartado', value: 'Vencimiento de fecha límite de apartado' },
  { label: 'Otro motivo (especificar)', value: 'otro' }
]

// Estado para impresión térmica
const printData = ref({
  apartado: null,
  abono: null,
  items: []
})

const apartadosQuery = useQuery({
  queryKey: ['apartados', computed(() => companyStore.activeCompanyId), statusFilter],
  enabled: computed(() => companyStore.isMotoTech),
  placeholderData: keepPreviousData,
  queryFn: async ({ signal }) => {
    try {
      const res = await listApartados({ status: statusFilter.value, signal })
      return res.map(a => ({
        ...a,
        numero_plazos: extractPlazos(a)
      }))
    } catch (err) {
      if (!isAbortError(err)) handleError(err)
      throw err
    }
  }
})
const { data: apartados = [] } = apartadosQuery
const { isInitialLoading, isRefreshing, isError } = resolveQueryState(apartadosQuery)

const fetchApartados = async () => {
  await queryClient.invalidateQueries({ queryKey: ['apartados'] })
}

const fetchProductos = async () => {
  if (productosList.value.length > 0) return
  try {
    const res = await getProductos({
      limit: 500,
      fields: 'id, nombre, talla, precio, precio_taller, costo, stock',
      withCount: false
    })
    productosList.value = res.data || []
  } catch (err) {
    console.warn('Error al cargar productos:', err)
  }
}

onMounted(() => {
  if (!companyStore.isMotoTech) {
    router.replace('/inicio')
    return
  }
  businessStore.fetchSettings()
})

const stats = computed(() => {
  const list = apartados.value || []
  const vigentes = list.filter(a => a.status !== 'cancelado')
  const total = list.length
  const totalMonto = vigentes.reduce((acc, a) => acc + Number(a.total || 0), 0)
  const totalAbonado = vigentes.reduce((acc, a) => acc + Number(a.total_abonado || 0), 0)
  const saldoPendiente = list.filter(a => a.status === 'activo').reduce((acc, a) => acc + Number(a.saldo_pendiente || 0), 0)
  const activos = list.filter(a => a.status === 'activo').length
  const liquidados = list.filter(a => a.status === 'liquidado').length
  const entregados = list.filter(a => a.status === 'entregado').length
  return { total, totalMonto, totalAbonado, saldoPendiente, activos, liquidados, entregados }
})

const filteredApartados = computed(() => {
  let list = apartados.value || []
  if (statusFilter.value !== 'all') {
    list = list.filter(a => a.status === statusFilter.value)
  }
  if (searchQuery.value.trim()) {
    const q = searchQuery.value.toLowerCase().trim()
    list = list.filter(a =>
      a.customer_name?.toLowerCase().includes(q) ||
      a.codigo_apartado?.toLowerCase().includes(q) ||
      a.customer_phone?.toLowerCase().includes(q)
    )
  }
  return list
})

const nuevoTotal = computed(() => {
  return nuevoForm.value.items.reduce((sum, item) => sum + (Number(item.qty || 1) * Number(item.unit_price || 0)), 0)
})

const openNuevoApartadoModal = () => {
  fetchProductos()
  isEditMode.value = false
  editingApartado.value = null
  const nextMonth = new Date()
  nextMonth.setDate(nextMonth.getDate() + 30)

  nuevoForm.value = {
    customerName: '',
    customerPhone: '',
    fechaEmision: getLocalDateString(new Date()),
    fechaLimite: getLocalDateString(nextMonth),
    numeroPlazos: 3,
    paymentMethod: 'efectivo',
    primaMonto: 0,
    notas: '',
    items: []
  }
  selectedProduct.value = null
  nuevoModalVisible.value = true
}

const openEditarModal = (apartado) => {
  fetchProductos()
  isEditMode.value = true
  editingApartado.value = apartado

  const plazos = extractPlazos(apartado)
  nuevoForm.value = {
    customerName: apartado.customer_name || '',
    customerPhone: apartado.customer_phone || '',
    fechaEmision: getLocalDateString(apartado.created_at || new Date()),
    fechaLimite: apartado.fecha_limite || '',
    numeroPlazos: plazos,
    paymentMethod: 'efectivo',
    primaMonto: Number(apartado.total_abonado || 0),
    notas: cleanNotas(apartado.notas),
    items: (apartado.items || []).map(i => ({
      product_id: i.product_id,
      product_name: i.product_name,
      qty: Number(i.qty || 1),
      unit_price: Number(i.unit_price || 0)
    }))
  }
  selectedProduct.value = null
  nuevoModalVisible.value = true
}

const addItemToNuevo = () => {
  if (!selectedProduct.value) return
  const prod = selectedProduct.value
  const price = Number(prod.precio || prod.precio_taller || prod.costo || 0)

  nuevoForm.value.items.push({
    product_id: prod.id,
    product_name: `${prod.nombre}${prod.talla ? ' (Talla: ' + prod.talla + ')' : ''}`,
    qty: 1,
    unit_price: price
  })
  selectedProduct.value = null
}

const removeItemFromNuevo = (idx) => {
  nuevoForm.value.items.splice(idx, 1)
}

const handleGuardarApartado = async () => {
  if (!nuevoForm.value.customerName?.trim()) {
    showWarning('Ingresa el nombre del cliente')
    return
  }
  if (nuevoForm.value.items.length === 0) {
    showWarning('Agrega al menos un casco o accesorio al apartado')
    return
  }
  if (nuevoTotal.value <= 0) {
    showWarning('El monto total del apartado debe ser mayor a 0')
    return
  }

  const invalidPriceItem = nuevoForm.value.items.find(i => !i.unit_price || Number(i.unit_price) <= 0)
  if (invalidPriceItem) {
    showWarning(`El producto "${invalidPriceItem.product_name}" tiene un precio de C$0.00. Ingresa un precio válido.`)
    return
  }

  try {
    isSaving.value = true
    const sanitizedItems = nuevoForm.value.items.map(i => ({
      product_id: i.product_id,
      product_name: i.product_name,
      qty: Number(i.qty || 1),
      unit_price: Number(i.unit_price || 0)
    }))

    if (isEditMode.value && editingApartado.value) {
      await actualizarApartado({
        apartadoId: editingApartado.value.id,
        customerName: nuevoForm.value.customerName.trim(),
        customerPhone: nuevoForm.value.customerPhone?.trim() || null,
        fechaEmision: nuevoForm.value.fechaEmision || null,
        fechaLimite: nuevoForm.value.fechaLimite || null,
        numeroPlazos: Number(nuevoForm.value.numeroPlazos || 3),
        notas: nuevoForm.value.notas?.trim() || null,
        items: sanitizedItems
      })

      localStorage.setItem(`apt_plazos_${editingApartado.value.id}`, String(nuevoForm.value.numeroPlazos || 3))

      showSuccess('Apartado actualizado y stock ajustado correctamente')
      nuevoModalVisible.value = false
      await fetchApartados()
    } else {
      const result = await crearApartado({
        customerId: null,
        customerName: nuevoForm.value.customerName.trim(),
        customerPhone: nuevoForm.value.customerPhone?.trim() || null,
        fechaEmision: nuevoForm.value.fechaEmision || null,
        fechaLimite: nuevoForm.value.fechaLimite || null,
        numeroPlazos: Number(nuevoForm.value.numeroPlazos || 3),
        notas: nuevoForm.value.notas?.trim() || null,
        items: sanitizedItems,
        primaMonto: Number(nuevoForm.value.primaMonto || 0),
        paymentMethod: nuevoForm.value.paymentMethod || 'efectivo',
        amountReceived: Number(nuevoForm.value.primaMonto || 0),
        changeGiven: 0
      })

      if (result) {
        if (typeof result === 'object') {
          result.numero_plazos = Number(nuevoForm.value.numeroPlazos || 3)
        }
        localStorage.setItem(`apt_plazos_${result?.id || result}`, String(nuevoForm.value.numeroPlazos || 3))
      }

      showSuccess('Apartado creado y casco reservado con éxito')
      nuevoModalVisible.value = false
      await fetchApartados()

      if (Number(nuevoForm.value.primaMonto) > 0) {
        printData.value = {
          apartado: result,
          abono: {
            monto: Number(nuevoForm.value.primaMonto),
            saldo_anterior: Number(result.total || nuevoTotal.value),
            saldo_nuevo: Number(result.saldo_pendiente ?? (Number(result.total || nuevoTotal.value) - Number(nuevoForm.value.primaMonto))),
            payment_method: nuevoForm.value.paymentMethod,
            amount_received: Number(nuevoForm.value.primaMonto),
            change_given: 0,
            numero_abono: 1,
            is_prima: true,
            created_at: result.created_at || new Date()
          },
          items: sanitizedItems
        }
        await nextTick()
        window.print()
      }
    }
  } catch (err) {
    handleError(err, 'Error al guardar el apartado')
  } finally {
    isSaving.value = false
  }
}

const openAbonarModal = (apartado) => {
  selectedApartado.value = apartado
  abonoForm.value = {
    monto: Math.min(500, apartado.saldo_pendiente),
    paymentMethod: 'efectivo',
    amountReceived: Math.min(500, apartado.saldo_pendiente),
    fechaAbono: getLocalDateString(new Date())
  }
  abonoModalVisible.value = true
}

const handleGuardarAbono = async () => {
  try {
    isSaving.value = true
    const apt = selectedApartado.value
    const monto = Number(abonoForm.value.monto)
    const amountReceived = Number(abonoForm.value.amountReceived || monto)
    const changeGiven = Math.max(0, amountReceived - monto)

    const result = await registrarAbono({
      apartadoId: apt.id,
      monto,
      paymentMethod: abonoForm.value.paymentMethod,
      amountReceived,
      changeGiven,
      fechaAbono: abonoForm.value.fechaAbono || null
    })

    showSuccess('Abono registrado exitosamente')
    abonoModalVisible.value = false
    await fetchApartados()

    const abonoTarget = {
      ...result.abono,
      amount_received: amountReceived,
      change_given: changeGiven
    }
    if (abonoForm.value.fechaAbono) {
      abonoTarget.created_at = abonoForm.value.fechaAbono
    }

    printData.value = {
      apartado: result.apartado,
      abono: abonoTarget,
      items: apt.items || []
    }
    await nextTick()
    window.print()
  } catch (err) {
    handleError(err)
  } finally {
    isSaving.value = false
  }
}

const openDetalleModal = (apartado) => {
  selectedApartado.value = apartado
  detalleModalVisible.value = true
}

const imprimirComprobante = async (apartado) => {
  if (!apartado) return
  printData.value = {
    apartado,
    abono: null,
    items: apartado.items || []
  }
  await nextTick()
  window.print()
}

const imprimirAbono = async (apartado, abono) => {
  if (!apartado || !abono) return
  printData.value = {
    apartado,
    abono,
    items: apartado.items || []
  }
  await nextTick()
  window.print()
}

const descargarComprobanteImagen = async (apartado, abono = null) => {
  if (!apartado) return
  try {
    const tipoDoc = abono ? 'RECIBO_ABONO' : 'COMPROBANTE_APARTADO'
    const cod = (apartado.codigo_apartado || 'MT').replace(/[^a-zA-Z0-9-_]/g, '')
    const cliente = (apartado.customer_name || 'cliente').replace(/\s+/g, '_')
    const fileName = `${tipoDoc}_${cod}_${cliente}.png`

    await downloadApartadoVoucherPNG({
      apartado,
      abono,
      items: apartado.items || [],
      business: businessStore.settings,
      isMotoTech: companyStore.isMotoTech,
      fileName
    })
  } catch (err) {
    handleError(err, 'Error al generar imagen del comprobante')
  }
}

const compartirWhatsApp = (apartado) => {
  if (!apartado) return
  const phone = (apartado.customer_phone || '').replace(/[^0-9]/g, '')
  const itemsList = (apartado.items || [])
    .map(i => `• ${i.product_name} (x${i.qty}) - ${formatCurrency(i.line_total || i.unit_price * i.qty)}`)
    .join('\n')

  const msg = `*🏍️ JY G MOTOTECH - COMPROBANTE DE APARTADO*\n` +
    `━━━━━━━━━━━━━━━━━━━━━━\n` +
    `📌 *Apartado:* #${apartado.codigo_apartado}\n` +
    `👤 *Cliente:* ${apartado.customer_name}\n` +
    (apartado.fecha_limite ? `📅 *Fecha Límite:* ${formatDateOnly(apartado.fecha_limite)}\n` : '') +
    `━━━━━━━━━━━━━━━━━━━━━━\n` +
    `📦 *Producto(s) Reservado(s):*\n${itemsList || '• Casco / Accesorio'}\n` +
    `━━━━━━━━━━━━━━━━━━━━━━\n` +
    `💰 *Precio Total:* ${formatCurrency(apartado.total)}\n` +
    `💵 *Total Abonado:* ${formatCurrency(apartado.total_abonado)}\n` +
    `⚠️ *SALDO PENDIENTE (DEUDA):* ${formatCurrency(apartado.saldo_pendiente)}\n` +
    `━━━━━━━━━━━━━━━━━━━━━━\n` +
    (Number(apartado.saldo_pendiente) <= 0
      ? `🎉 *¡PRODUCTO LIQUIDADO AL 100%!* Puede pasar a retirarlo.\n`
      : `Conserve este comprobante para realizar sus próximos abonos o retirar su producto.\n`) +
    `¡Gracias por su preferencia en JyG MotoTech!`

  const cleanPhone = phone.startsWith('505') ? phone : (phone.length === 8 ? `505${phone}` : phone)
  const url = cleanPhone.length >= 8
    ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`
    : `https://wa.me/?text=${encodeURIComponent(msg)}`

  window.open(url, '_blank')
}

const confirmarEntrega = (apartado) => {
  confirm.require({
    message: `¿Confirmar entrega de los productos a ${apartado.customer_name}?`,
    header: 'Entregar casco / accesorio',
    icon: 'pi pi-check-circle',
    acceptLabel: 'Sí, entregar',
    rejectLabel: 'Cancelar',
    accept: async () => {
      try {
        await marcarEntregado(apartado.id)
        showSuccess('Apartado finalizado y productos entregados al cliente')
        await fetchApartados()
      } catch (err) {
        handleError(err)
      }
    }
  })
}

const openDevolucionModal = (apartado) => {
  devolucionApartado.value = apartado
  devolucionMotivoPreset.value = 'Desistimiento / Cancelación voluntaria del cliente'
  devolucionMotivoCustom.value = ''
  devolucionModalVisible.value = true
}

const handleEjecutarDevolucion = async () => {
  if (!devolucionApartado.value) return
  const motivo = devolucionMotivoPreset.value === 'otro'
    ? (devolucionMotivoCustom.value?.trim() || 'Otro motivo')
    : devolucionMotivoPreset.value

  try {
    isSaving.value = true
    await cancelarApartado(devolucionApartado.value.id, motivo)
    showSuccess('Devolución procesada con éxito y stock reincorporado al inventario')
    devolucionModalVisible.value = false
    await Promise.all([
      fetchApartados(),
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] }),
      queryClient.invalidateQueries({ queryKey: ['reportes-completos'] }),
      queryClient.invalidateQueries({ queryKey: ['sales-orders'] }),
      queryClient.invalidateQueries({ queryKey: ['productos'] })
    ])
  } catch (err) {
    handleError(err, 'Error al procesar la devolución')
  } finally {
    isSaving.value = false
  }
}

const getStatusLabel = (st) => ({
  activo: 'Activo (En pagos)',
  liquidado: 'Listo para entregar',
  entregado: 'Entregado',
  cancelado: 'Cancelado / Devuelto'
}[st] || st)

const statusPillClass = (st) => ({
  activo: 'bg-[#E8EAF8] text-[#23235B]',
  liquidado: 'bg-[#E3F6EC] text-[#17714A]',
  entregado: 'bg-[#F3F5FA] text-[#43476B]',
  cancelado: 'bg-[#FDE9E3] text-[#9B2C1F]'
}[st] || 'bg-[#E8EAF8] text-[#23235B]')

const getInitials = (name) => {
  const parts = String(name || 'C').trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

const formatDate = (ds) => formatDateTime(ds)
const formatDateOnly = (ds) => formatDateOnlyHelper(ds)

const pctOf = (paid, total) => Math.max(0, Math.min(100, Math.round((Number(paid || 0) / (Number(total) || 1)) * 100)))

const primaExcede = computed(() => Number(nuevoForm.value.primaMonto || 0) > nuevoTotal.value)

const nuevoSaldoRestante = computed(() => Math.max(0, nuevoTotal.value - (isEditMode.value
  ? Number(editingApartado.value?.total_abonado || 0)
  : Number(nuevoForm.value.primaMonto || 0))))

const editPct = computed(() => pctOf(editingApartado.value?.total_abonado, nuevoTotal.value))

const nuevoHint = computed(() => {
  const faltaCliente = !nuevoForm.value.customerName
  const faltaProducto = nuevoForm.value.items.length === 0
  if (faltaCliente && faltaProducto) return 'Agrega el cliente y al menos un producto'
  if (faltaCliente) return 'Falta el nombre del cliente'
  if (faltaProducto) return 'Agrega al menos un producto'
  return ''
})

const abonoExcede = computed(() =>
  Number(abonoForm.value.monto || 0) > Number(selectedApartado.value?.saldo_pendiente || 0) + 0.001)

const abonoPct = computed(() => {
  const a = selectedApartado.value
  if (!a) return { now: 0, after: 0 }
  const paid = Number(a.total_abonado || 0)
  return { now: pctOf(paid, a.total), after: pctOf(paid + Number(abonoForm.value.monto || 0), a.total) }
})

const detallePct = computed(() => selectedApartado.value?.status === 'cancelado'
  ? 0
  : pctOf(selectedApartado.value?.total_abonado, selectedApartado.value?.total))

const SOON_DAYS = 14

const clearFilters = () => {
  searchQuery.value = ''
  statusFilter.value = 'all'
}

const countLabel = computed(() => {
  if (isInitialLoading.value) return 'Cargando…'
  const n = filteredApartados.value.length
  return n + (n === 1 ? ' apartado' : ' apartados')
})

const daysUntil = (ds) => {
  if (!ds) return null
  const [y, m, d] = String(ds).slice(0, 10).split('-').map(Number)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Math.round((new Date(y, m - 1, d) - today) / 86400000)
}

const rowsView = computed(() => filteredApartados.value.map(a => {
  const isCancelado = a.status === 'cancelado'
  const total = Number(a.total || 0)
  const paid = isCancelado ? 0 : Number(a.total_abonado || 0)
  const saldo = isCancelado ? 0 : Math.max(0, Number(a.saldo_pendiente ?? total - paid))
  const pct = isCancelado ? 0 : Math.min(100, Math.round((paid / (total || 1)) * 100))
  const enPagos = a.status === 'activo'
  const days = daysUntil(a.fecha_limite)
  const isSoon = enPagos && days !== null && days <= SOON_DAYS

  let dueHint = ''
  if (a.status === 'cancelado') dueHint = 'Devuelto'
  else if (a.status === 'entregado') dueHint = 'Entregado al cliente'
  else if (saldo <= 0) dueHint = 'Pagado en su totalidad'
  else if (days === null) dueHint = ''
  else if (days < 0) dueHint = 'Vencido hace ' + (-days) + ' días'
  else if (days === 0) dueHint = 'Vence hoy'
  else dueHint = (isSoon ? 'Vence en ' : 'En ') + days + ' días'

  const products = (a.items || []).map(i => i.product_name + (Number(i.qty) > 1 ? ` (x${i.qty})` : ''))
  const more = products.length - 2

  const acts = [
    { key: 'comprobante', label: 'Descargar comprobante PNG', iconComp: ImageIcon, run: () => descargarComprobanteImagen(a) },
    { key: 'imprimir', label: 'Imprimir ticket', iconComp: Printer, run: () => imprimirComprobante(a) },
    { key: 'whatsapp', label: 'Enviar por WhatsApp', iconComp: MessageCircle, run: () => compartirWhatsApp(a) },
    (a.status === 'activo' || a.status === 'liquidado') && { key: 'editar', label: 'Editar apartado', iconComp: Pencil, run: () => openEditarModal(a) },
    a.status === 'activo' && { key: 'abono', label: 'Registrar abono', iconComp: PlusCircle, primary: true, run: () => openAbonarModal(a) },
    a.status === 'liquidado' && { key: 'entregar', label: 'Entregar al cliente', iconComp: CheckCircle2, primary: true, run: () => confirmarEntrega(a) },
    { key: 'historial', label: 'Ver historial de abonos', iconComp: Eye, run: () => openDetalleModal(a) },
    a.status !== 'cancelado' && { key: 'devolucion', label: 'Devolución completa', iconComp: RotateCcw, danger: true, run: () => openDevolucionModal(a) }
  ].filter(Boolean)

  return {
    id: a.id,
    code: a.codigo_apartado,
    client: a.customer_name,
    phone: a.customer_phone,
    products,
    moreLabel: more > 0 ? `+${more} producto${more > 1 ? 's' : ''}` : '',
    total, paid, saldo, pct,
    issued: a.created_at ? formatDateOnly(a.created_at) : '—',
    due: a.fecha_limite ? formatDateOnly(a.fecha_limite) : '—',
    dueHint,
    dueColor: (days !== null && days < 0 && enPagos) ? '#9B2C1F' : (isSoon ? '#8A4B00' : '#54587A'),
    dueWeight: isSoon ? 700 : 400,
    saldoColor: saldo <= 0 ? '#54587A' : '#14153A',
    barColor: saldo <= 0 ? '#17714A' : '#23235B',
    statusLabel: getStatusLabel(a.status),
    pillClass: statusPillClass(a.status),
    acts
  }
}))
</script>
