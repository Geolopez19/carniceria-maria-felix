<template>
  <div class="max-w-7xl mx-auto flex flex-col gap-6 tabular-nums">
    <!-- Header GL Solutions · Noche y Menta -->
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div class="flex flex-col gap-0.5">
        <h1 class="text-[28px] md:text-[32px] font-extrabold tracking-[-0.03em] text-[#14153A] m-0">
          Inventario
        </h1>
        <p class="text-[15px] text-[#54587A] m-0">
          Catálogo de cascos, accesorios y existencias.
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-3 w-full sm:w-auto">
        <!-- Pestañas píldora GL -->
        <div role="tablist" aria-label="Vistas de inventario" class="inline-flex items-center p-1 bg-white border border-[#E1E4F0] rounded-full gap-1">
          <button
            type="button"
            role="tab"
            :aria-selected="activeTab === '0'"
            @click="activeTab = '0'"
            class="h-[40px] px-4 rounded-full text-[13px] font-bold border-0 cursor-pointer transition-colors"
            :class="activeTab === '0' ? 'bg-[#23235B] text-white' : 'bg-transparent text-[#43476B] hover:text-[#14153A]'"
          >
            Productos
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="activeTab === '1'"
            @click="switchToHistorial"
            class="h-[40px] px-4 rounded-full text-[13px] font-bold border-0 cursor-pointer transition-colors"
            :class="activeTab === '1' ? 'bg-[#23235B] text-white' : 'bg-transparent text-[#43476B] hover:text-[#14153A]'"
          >
            Historial
          </button>
        </div>

        <!-- Único botón menta de la pantalla -->
        <button
          type="button"
          @click="abrirModal('crear')"
          class="h-[50px] px-6 rounded-full bg-[#7FD8BE] text-[#14153A] font-extrabold text-[15px] inline-flex items-center justify-center gap-2 border-0 cursor-pointer transition-opacity hover:opacity-90 flex-1 sm:flex-initial"
        >
          <Plus class="w-[18px] h-[18px]" stroke-width="2.8" aria-hidden="true" />
          Agregar producto
        </button>
      </div>
    </div>

    <!-- Pestaña 0: Productos -->
    <template v-if="activeTab === '0'">
      <!-- Resumen KPIs MotoTech -->
      <div class="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div class="bg-[#23235B] text-white rounded-[24px] p-5 flex flex-col gap-1 col-span-2 lg:col-span-1 min-w-0">
          <span class="text-[13px] font-semibold text-[#C9CCEB]">Valor del inventario</span>
          <span v-if="resumenState.isInitialLoading.value" class="gl-sk-dark h-8 w-32 my-0.5"></span>
          <span v-else class="text-[20px] sm:text-[22px] xl:text-[26px] leading-tight font-extrabold tracking-[-0.03em] break-words gl-fade-in">
            {{ formatCurrency(metricas.valorTotal) }}
          </span>
        </div>

        <div class="bg-white border border-[#E1E4F0] rounded-[24px] p-5 flex flex-col gap-1 min-w-0">
          <span class="text-[13px] font-semibold text-[#54587A]">Inversión (Costo)</span>
          <span v-if="resumenState.isInitialLoading.value" class="gl-sk h-8 w-28 my-0.5"></span>
          <span v-else class="text-[20px] sm:text-[22px] xl:text-[26px] leading-tight font-extrabold tracking-[-0.03em] text-[#14153A] break-words gl-fade-in">
            {{ formatCurrency(metricas.inversionTotal) }}
          </span>
        </div>

        <div class="bg-white border border-[#E1E4F0] rounded-[24px] p-5 flex flex-col gap-1 min-w-0">
          <span class="text-[13px] font-semibold text-[#54587A]">Ganancia proyectada</span>
          <span v-if="resumenState.isInitialLoading.value" class="gl-sk h-8 w-28 my-0.5"></span>
          <span v-else class="text-[20px] sm:text-[22px] xl:text-[26px] leading-tight font-extrabold tracking-[-0.03em] text-[#17714A] break-words gl-fade-in">
            {{ formatCurrency(metricas.gananciaProyectada) }}
          </span>
        </div>

        <div class="bg-white border border-[#E1E4F0] rounded-[24px] p-5 flex flex-col gap-1 min-w-0">
          <span class="text-[13px] font-semibold text-[#54587A]">Stock total</span>
          <span v-if="resumenState.isInitialLoading.value" class="gl-sk h-8 w-20 my-0.5"></span>
          <span v-else class="text-[20px] sm:text-[22px] xl:text-[26px] leading-tight font-extrabold tracking-[-0.03em] text-[#14153A] break-words gl-fade-in">
            {{ formatStock(metricas.stockTotal) }} <span class="text-[13px] font-semibold text-[#54587A]">und</span>
          </span>
        </div>

        <div class="bg-white border border-[#E1E4F0] rounded-[24px] p-5 flex flex-col gap-1 col-span-2 lg:col-span-1 min-w-0">
          <span class="text-[13px] font-semibold text-[#54587A]">Productos</span>
          <span v-if="resumenState.isInitialLoading.value && productosState.isInitialLoading.value" class="gl-sk h-8 w-16 my-0.5"></span>
          <div v-else class="flex items-center justify-between gap-2 flex-wrap gl-fade-in">
            <span class="text-[20px] sm:text-[22px] xl:text-[26px] leading-tight font-extrabold tracking-[-0.03em] text-[#14153A]">{{ totalProductos }}</span>
            <span v-if="metricas.bajoStock > 0" class="px-3 py-1 rounded-full bg-[#FFF1E0] text-[#8A4B00] text-[12px] font-extrabold whitespace-nowrap">
              {{ metricas.bajoStock }} bajo
            </span>
          </div>
        </div>
      </div>

      <QueryBanner
        v-if="productosState.isError.value"
        :is-error="true"
        error-message="No pudimos cargar los productos."
        @retry="productosQuery.refetch()"
      />

      <!-- Contenedor principal de productos -->
      <section class="bg-white border border-[#E1E4F0] rounded-[28px] overflow-hidden">
        <div class="px-4 sm:px-6 py-4 border-b border-[#EAECF5] flex flex-col gap-3">
          <div class="flex flex-wrap items-center gap-3">
            <label class="flex items-center gap-3 bg-[#F3F5FA] border border-[#E1E4F0] rounded-full px-4 h-[46px] flex-1 min-w-[240px] focus-within:border-2 focus-within:border-[#23235B]">
              <Search class="w-[18px] h-[18px] text-[#54587A] shrink-0" aria-hidden="true" />
              <input
                v-model="busqueda"
                type="text"
                placeholder="Buscar producto por nombre, código, marca o modelo..."
                aria-label="Buscar producto"
                class="flex-1 min-w-0 border-0 outline-none bg-transparent text-[14px] text-[#14153A] placeholder-[#54587A]"
              />
            </label>

            <Select
              v-model="filtroCategoria"
              :options="todasLasCategorias"
              placeholder="Todas las categorías"
              class="w-full sm:w-56"
              showClear
            />

            <QueryBanner v-if="productosState.isRefreshing.value" :is-refreshing="true" />
          </div>

          <div v-if="todasLasCategorias.length > 0" class="hidden sm:flex flex-wrap gap-2">
            <button
              type="button"
              @click="filtroCategoria = null"
              class="h-[36px] px-4 rounded-full border text-[13px] font-bold cursor-pointer transition-colors"
              :class="!filtroCategoria ? 'bg-[#23235B] border-[#23235B] text-white' : 'bg-[#F3F5FA] border-[#E1E4F0] text-[#43476B] hover:text-[#14153A]'"
            >
              Todas
            </button>
            <button
              v-for="cat in todasLasCategorias"
              :key="cat"
              type="button"
              @click="filtroCategoria = filtroCategoria === cat ? null : cat"
              class="h-[36px] px-4 rounded-full border text-[13px] font-bold cursor-pointer transition-colors"
              :class="filtroCategoria === cat ? 'bg-[#23235B] border-[#23235B] text-white' : 'bg-[#F3F5FA] border-[#E1E4F0] text-[#43476B] hover:text-[#14153A]'"
            >
              {{ cat }}
            </button>
          </div>
        </div>

        <TableSkeleton v-if="productosState.isInitialLoading.value" :rows="8" :columns="8" />

        <template v-else>
          <!-- Vista Móvil y Tablet (Tarjetas estilo MInventario.html) -->
          <div class="lg:hidden p-3 flex flex-col gap-2.5 gl-fade-in">
            <div v-if="productos.length === 0" class="py-10 text-center text-[14px] text-[#54587A]">
              No se encontraron productos con los filtros actuales.
            </div>
            <div
              v-for="prod in productos"
              :key="prod.id"
              class="bg-white border border-[#E1E4F0] rounded-[20px] p-4 flex flex-col gap-3"
            >
              <div class="flex items-start gap-3">
                <div
                  class="w-[42px] h-[42px] rounded-[14px] flex items-center justify-center shrink-0"
                  :style="{ background: getStockVisual(prod.stock, prod.tipo_venta).tint, color: getStockVisual(prod.stock, prod.tipo_venta).ink }"
                >
                  <Package class="w-5 h-5" aria-hidden="true" />
                </div>
                <div class="flex-1 min-w-0">
                  <div class="flex items-start justify-between gap-2">
                    <span class="text-[15px] font-extrabold text-[#14153A] truncate">{{ prod.nombre }}</span>
                    <span
                      v-if="prod.tipo_venta === 'SERVICIO' && Number(prod.precio || 0) <= 0"
                      class="px-2.5 py-0.5 rounded-full bg-[#E8EAF8] text-[#23235B] text-[11.5px] font-extrabold shrink-0"
                    >
                      Precio variable
                    </span>
                    <span v-else class="text-[15px] font-extrabold text-[#14153A] shrink-0">{{ formatCurrency(prod.precio) }}</span>
                  </div>
                  <div class="flex flex-wrap items-center gap-1.5 mt-0.5 text-[12px] text-[#54587A]">
                    <span v-if="prod.marca" class="font-bold text-[#23235B]">{{ prod.marca }}</span>
                    <span v-if="prod.talla">· Talla {{ prod.talla }}</span>
                    <span v-if="prod.color">· {{ prod.color }}</span>
                    <span v-if="prod.codigo" class="font-mono">· {{ prod.codigo }}</span>
                  </div>
                  <div v-if="prod.tipo_venta === 'SERVICIO'" class="flex items-center gap-2 mt-2">
                    <span class="px-2.5 py-0.5 rounded-full bg-[#E8EAF8] text-[#23235B] text-[11.5px] font-extrabold">
                      Servicio / Envío · Sin stock
                    </span>
                  </div>
                  <div v-else class="flex items-center gap-2.5 mt-2">
                    <span class="text-[12px] font-bold shrink-0" :style="{ color: getStockVisual(prod.stock, prod.tipo_venta).ink }">
                      {{ formatStock(prod.stock) }} {{ prod.unidad_medida || 'und' }} · {{ getStockVisual(prod.stock, prod.tipo_venta).label }}
                    </span>
                    <div class="flex-1 h-[7px] rounded bg-[#E4E7F2] overflow-hidden">
                      <div class="h-full rounded" :style="{ width: getStockVisual(prod.stock, prod.tipo_venta).pct, background: getStockVisual(prod.stock, prod.tipo_venta).bar }"></div>
                    </div>
                  </div>
                </div>
              </div>

              <div class="flex items-center justify-end gap-1.5 pt-2 border-t border-[#EAECF5]">
                <button type="button" @click="abrirModalEtiqueta(prod)" aria-label="Código QR y barras" class="w-11 h-11 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] flex items-center justify-center cursor-pointer">
                  <QrCode class="w-4 h-4" />
                </button>
                <button v-if="prod.tipo_venta !== 'SERVICIO'" type="button" @click="abrirModalEntrada(prod)" aria-label="Agregar stock" class="w-11 h-11 rounded-full border border-[#E1E4F0] bg-[#E3F6EC] text-[#17714A] flex items-center justify-center cursor-pointer">
                  <Plus class="w-4 h-4" />
                </button>
                <button type="button" @click="abrirModal('editar', prod)" aria-label="Editar producto" class="w-11 h-11 rounded-full border border-[#E1E4F0] bg-white text-[#23235B] flex items-center justify-center cursor-pointer">
                  <Pencil class="w-4 h-4" />
                </button>
                <button type="button" @click="confirmarEliminar(prod)" aria-label="Eliminar producto" class="w-11 h-11 rounded-full border border-[#E1E4F0] bg-[#FDE9E3] text-[#9B2C1F] flex items-center justify-center cursor-pointer">
                  <Trash2 class="w-4 h-4" />
                </button>
              </div>
            </div>

            <div v-if="totalProductos > rowsPerPage" class="flex items-center justify-between pt-2 px-1 text-[13px] text-[#54587A]">
              <span>Pág. {{ currentPage + 1 }} de {{ Math.max(1, Math.ceil(totalProductos / rowsPerPage)) }}</span>
              <div class="flex gap-2">
                <button
                  type="button"
                  :disabled="currentPage === 0"
                  @click="currentPage--"
                  class="h-[44px] px-4 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] font-bold text-[13px] disabled:opacity-40 cursor-pointer"
                >
                  Anterior
                </button>
                <button
                  type="button"
                  :disabled="(currentPage + 1) * rowsPerPage >= totalProductos"
                  @click="currentPage++"
                  class="h-[44px] px-4 rounded-full border border-[#E1E4F0] bg-white text-[#14153A] font-bold text-[13px] disabled:opacity-40 cursor-pointer"
                >
                  Siguiente
                </button>
              </div>
            </div>
          </div>

          <!-- Vista Escritorio (con acciones fijadas a la derecha) -->
          <div class="hidden lg:block gl-fade-in">
            <DataTable 
              :value="productos" 
              :loading="false" 
              lazy
              paginator
              scrollable
              :rows="rowsPerPage"
              :totalRecords="totalProductos"
              :rowsPerPageOptions="[20, 50, 100]"
              @page="onPage"
              @sort="onSort"
              paginatorTemplate="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink CurrentPageReport RowsPerPageDropdown"
              currentPageReportTemplate="{first} a {last} de {totalRecords}"
              stripedRows 
              class="gl-table"
            >
              <template #empty>
                <div class="py-10 text-center text-[14px] text-[#54587A]">No se encontraron productos con los filtros actuales.</div>
              </template>
              <Column field="nombre" header="Producto" sortable>
                <template #body="{ data }">
                  <div class="flex items-center gap-3 min-w-0 max-w-[230px]">
                    <div class="w-9 h-9 rounded-[12px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center shrink-0">
                      <Package class="w-[17px] h-[17px]" aria-hidden="true" />
                    </div>
                    <div class="flex flex-col min-w-0">
                      <span class="font-extrabold text-[14px] text-[#14153A] truncate" :title="data.nombre">{{ data.nombre }}</span>
                      <span class="text-[11.5px] font-mono text-[#54587A] truncate">
                        {{ data.codigo || 'Sin código' }}<template v-if="data.modelo"> · {{ data.modelo }}</template>
                      </span>
                    </div>
                  </div>
                </template>
              </Column>
              <Column field="marca" header="Marca · Talla" sortable>
                <template #body="{ data }">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span v-if="data.tipo_venta === 'SERVICIO' && !data.marca" class="px-2.5 py-0.5 rounded-full bg-[#E8EAF8] text-[#23235B] text-[11px] font-extrabold">
                      Servicio / Envío
                    </span>
                    <span v-else class="text-[13px] font-bold text-[#14153A]">{{ data.marca || '—' }}</span>
                    <span v-if="data.talla" class="px-2 py-0.5 rounded-full bg-[#E8EAF8] text-[#23235B] text-[11px] font-extrabold">{{ data.talla }}</span>
                  </div>
                  <span v-if="data.color || data.categoria" class="text-[11px] text-[#54587A]">{{ data.color || data.categoria }}</span>
                </template>
              </Column>
              <Column field="stock" header="Existencias" sortable>
                <template #body="{ data }">
                  <span
                    v-if="data.tipo_venta === 'SERVICIO'"
                    class="inline-block px-2.5 py-1 rounded-full bg-[#E8EAF8] text-[#23235B] text-[11.5px] font-extrabold whitespace-nowrap"
                  >
                    Sin stock
                  </span>
                  <div v-else class="flex items-center gap-2">
                    <span
                      class="font-extrabold text-[13.5px] whitespace-nowrap"
                      :class="Number(data.stock || 0) <= 0 ? 'text-[#9B2C1F]' : 'text-[#14153A]'"
                    >
                      {{ formatStock(data.stock) }} <span class="text-[11px] font-semibold text-[#54587A]">{{ data.unidad_medida || 'und' }}</span>
                    </span>
                    <div class="w-14 h-2 rounded bg-[#E4E7F2] overflow-hidden shrink-0 hidden xl:block">
                      <div class="h-full rounded" :style="{ width: getStockVisual(data.stock, data.tipo_venta).pct, background: getStockVisual(data.stock, data.tipo_venta).bar }"></div>
                    </div>
                  </div>
                </template>
              </Column>
              <Column field="costo" header="Costo" sortable class="text-right">
                <template #body="{ data }">
                  <span class="text-[13px] font-semibold text-[#43476B] whitespace-nowrap">{{ formatCurrency(data.costo || 0) }}</span>
                </template>
              </Column>
              <Column field="precio" header="Precio" sortable class="text-right">
                <template #body="{ data }">
                  <span
                    v-if="data.tipo_venta === 'SERVICIO' && Number(data.precio || 0) <= 0"
                    class="inline-block px-2.5 py-0.5 rounded-full bg-[#E8EAF8] text-[#23235B] text-[11.5px] font-extrabold whitespace-nowrap"
                  >
                    Variable
                  </span>
                  <span v-else class="font-extrabold text-[13.5px] text-[#14153A] whitespace-nowrap">{{ formatCurrency(data.precio || 0) }}</span>
                </template>
              </Column>
              <Column header="Margen" class="hidden xl:table-cell text-right">
                <template #body="{ data }">
                  <span
                    v-if="data.tipo_venta === 'SERVICIO' && Number(data.precio || 0) <= 0"
                    class="px-2.5 py-1 rounded-full bg-[#E8EAF8] text-[#23235B] text-[11.5px] font-extrabold whitespace-nowrap"
                  >
                    Variable
                  </span>
                  <span
                    v-else
                    class="px-2.5 py-1 rounded-full text-[11.5px] font-extrabold whitespace-nowrap"
                    :class="((data.precio || 0) - (data.costo || 0)) >= 0 ? 'bg-[#E3F6EC] text-[#17714A]' : 'bg-[#FDE9E3] text-[#9B2C1F]'"
                  >
                    +{{ formatCurrency((data.precio || 0) - (data.costo || 0)) }}
                  </span>
                </template>
              </Column>
              <Column header="Estado">
                <template #body="{ data }">
                  <span
                    class="inline-block px-2.5 py-1 rounded-full text-[11.5px] font-extrabold leading-tight"
                    :style="{ background: getStockVisual(data.stock, data.tipo_venta).tint, color: getStockVisual(data.stock, data.tipo_venta).ink }"
                  >
                    {{ getStockVisual(data.stock, data.tipo_venta).label }}
                  </span>
                </template>
              </Column>
              <Column header="Acciones" style="min-width: 140px" frozen alignFrozen="right">
                <template #body="{ data }">
                  <div class="flex items-center justify-end gap-0.5 whitespace-nowrap">
                    <button type="button" @click="abrirModalEtiqueta(data)" title="Ver / Imprimir Código de Barras / QR" aria-label="Ver código de barras y QR" class="w-8 h-8 rounded-full border-0 bg-transparent hover:bg-[#F3F5FA] text-[#43476B] flex items-center justify-center cursor-pointer transition-colors">
                      <QrCode class="w-4 h-4" />
                    </button>
                    <button v-if="data.tipo_venta !== 'SERVICIO'" type="button" @click="abrirModalEntrada(data)" title="Agregar Stock" aria-label="Agregar stock" class="w-8 h-8 rounded-full border-0 bg-transparent hover:bg-[#E3F6EC] text-[#17714A] flex items-center justify-center cursor-pointer transition-colors">
                      <Plus class="w-4 h-4" />
                    </button>
                    <button type="button" @click="abrirModal('editar', data)" title="Editar" aria-label="Editar producto" class="w-8 h-8 rounded-full border-0 bg-transparent hover:bg-[#E8EAF8] text-[#23235B] flex items-center justify-center cursor-pointer transition-colors">
                      <Pencil class="w-4 h-4" />
                    </button>
                    <button type="button" @click="confirmarEliminar(data)" title="Eliminar" aria-label="Eliminar producto" class="w-8 h-8 rounded-full border-0 bg-transparent hover:bg-[#FDE9E3] text-[#9B2C1F] flex items-center justify-center cursor-pointer transition-colors">
                      <Trash2 class="w-4 h-4" />
                    </button>
                  </div>
                </template>
              </Column>
            </DataTable>
          </div>
        </template>
      </section>
    </template>

    <!-- Pestaña 1: Historial -->
    <template v-else>
      <section class="bg-white border border-[#E1E4F0] rounded-[28px] overflow-hidden gl-fade-in">
        <div class="px-4 sm:px-6 py-4 border-b border-[#EAECF5] flex flex-wrap items-center justify-between gap-3">
          <h2 class="m-0 text-[20px] font-extrabold tracking-[-0.02em] text-[#14153A]">Historial de movimientos</h2>
          <div class="flex items-center gap-2 w-full sm:w-auto">
            <label class="flex items-center gap-2.5 bg-[#F3F5FA] border border-[#E1E4F0] rounded-full px-4 h-[44px] flex-1 sm:w-64 focus-within:border-2 focus-within:border-[#23235B]">
              <Search class="w-4 h-4 text-[#54587A] shrink-0" aria-hidden="true" />
              <input v-model="busquedaHistorial" type="text" placeholder="Filtrar historial..." class="flex-1 min-w-0 border-0 outline-none bg-transparent text-[14px] text-[#14153A] placeholder-[#54587A]" />
            </label>
            <button
              type="button"
              @click="fetchHistorial"
              :disabled="loadingHistorial"
              aria-label="Actualizar historial"
              class="w-11 h-11 rounded-full border border-[#E1E4F0] bg-white text-[#23235B] hover:bg-[#F3F5FA] flex items-center justify-center cursor-pointer shrink-0"
            >
              <RefreshCw class="w-4 h-4" :class="{ 'animate-spin': loadingHistorial }" />
            </button>
          </div>
        </div>
        <TableSkeleton v-if="loadingHistorial && movimientos.length === 0" :rows="8" :columns="6" />
        <DataTable 
          v-else
          :value="movimientosFiltrados" 
          :loading="false" 
          paginator :rows="15"
          stripedRows 
          scrollable
          class="gl-table"
          paginatorTemplate="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink CurrentPageReport RowsPerPageDropdown"
          currentPageReportTemplate="{first} a {last} de {totalRecords}"
        >
          <template #empty>
            <div class="py-10 text-center text-[14px] text-[#54587A]">No hay movimientos registrados.</div>
          </template>
          <Column field="created_at" header="Fecha" sortable>
            <template #body="{ data }">
              <span class="text-[13px] text-[#54587A]">{{ formatFecha(data.created_at) }}</span>
            </template>
          </Column>
          <Column field="producto_nombre" header="Producto" sortable>
            <template #body="{ data }">
              <span class="font-bold text-[#14153A]">{{ data.producto_nombre }}</span>
            </template>
          </Column>
          <Column field="tipo" header="Tipo" sortable>
            <template #body="{ data }">
              <span
                class="px-3 py-1 rounded-full text-[11px] font-extrabold uppercase"
                :class="data.tipo === 'entrada' ? 'bg-[#E3F6EC] text-[#17714A]' : 'bg-[#FDE9E3] text-[#9B2C1F]'"
              >
                {{ data.tipo === 'entrada' ? 'Entrada' : 'Salida' }}
              </span>
            </template>
          </Column>
          <Column field="cantidad" header="Cant." sortable class="text-right">
            <template #body="{ data }">
              <span class="font-bold text-[#14153A]">{{ Number(data.cantidad || 0).toLocaleString('es-NI', { maximumFractionDigits: 4 }) }}</span>
            </template>
          </Column>
          <Column field="stock_nuevo" header="Stock Final" class="text-right font-extrabold text-[#14153A]"></Column>
          <Column field="motivo" header="Motivo" class="hidden lg:table-cell">
            <template #body="{ data }">
              <span class="text-[13px] text-[#54587A]">{{ data.motivo || '—' }}</span>
            </template>
          </Column>
        </DataTable>
      </section>
    </template>

    <!-- Modal 1: Producto (Componente Reutilizable) -->
    <ProductFormDialog
      v-model:visible="modal.visible"
      :mode="modal.modo"
      :initial-data="modal.producto"
      :categories="todasLasCategorias"
      @saved="onProductSaved"
    />

    <!-- Modal 2: Entrada rápida de Stock -->
    <Dialog v-model:visible="modalEntrada.visible" header="Agregar stock" modal class="w-full max-w-[92vw] md:max-w-sm gl-dialog">
      <div class="flex flex-col gap-4 tabular-nums" v-if="modalEntrada.producto">
        <div class="bg-[#F3F5FA] border border-[#E1E4F0] rounded-[16px] p-3.5 flex flex-col gap-1">
          <span class="text-[12px] font-bold text-[#54587A]">Producto</span>
          <span class="text-[16px] font-extrabold text-[#14153A]">{{ modalEntrada.producto.nombre }}</span>
          <span class="text-[12px]" :class="Number(modalEntrada.producto.stock || 0) < 0 ? 'text-[#9B2C1F] font-bold' : 'text-[#54587A]'">
            Stock actual: <strong>{{ formatStock(modalEntrada.producto.stock) }} {{ modalEntrada.producto.unidad_medida || 'und' }}</strong>
          </span>
        </div>

        <div v-if="Number(modalEntrada.producto.stock || 0) < 0" class="bg-[#FFF1E0] text-[#8A4B00] rounded-[14px] px-3.5 py-2.5 text-[12px] font-semibold">
          Este producto tiene saldo negativo por ventas previas; el ingreso compensará primero ese saldo.
        </div>

        <div class="flex flex-col gap-2">
          <label for="cantidad_entrada" class="text-[14px] font-bold text-[#14153A]">Cantidad a ingresar ({{ modalEntrada.producto.unidad_medida || 'und' }})</label>
          <InputNumber
            id="cantidad_entrada"
            v-model="modalEntrada.cantidad"
            :min="0"
            :minFractionDigits="0"
            :maxFractionDigits="3"
            :step="isFractionalUnit(modalEntrada.producto) ? 0.5 : 1"
            autoFocus
            fluid
          />
        </div>

        <div class="bg-[#E3F6EC] text-[#17714A] rounded-[16px] px-4 py-3 flex items-center justify-between text-[13px] font-bold">
          <span>Nuevo stock estimado</span>
          <span class="text-[16px] font-extrabold">
            {{ formatStock(Number(modalEntrada.producto.stock || 0) + Number(modalEntrada.cantidad || 0)) }} {{ modalEntrada.producto.unidad_medida || 'und' }}
          </span>
        </div>
      </div>
      <template #footer>
        <div class="flex justify-end gap-2.5 w-full">
          <button type="button" @click="modalEntrada.visible = false" class="h-[46px] px-5 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] font-bold text-[14px] cursor-pointer hover:bg-[#F3F5FA]">
            Cancelar
          </button>
          <button type="button" @click="guardarEntradaStock" :disabled="guardando" class="h-[46px] px-6 rounded-full border-0 bg-[#23235B] text-white font-bold text-[14px] cursor-pointer inline-flex items-center gap-2 disabled:opacity-60">
            <i v-if="guardando" class="pi pi-spin pi-spinner text-xs"></i>
            <span>Confirmar entrada</span>
          </button>
        </div>
      </template>
    </Dialog>

    <!-- Modal 3: Etiqueta (Código de Barras y QR) -->
    <ProductLabelModal
      v-model:visible="modalEtiqueta.visible"
      :producto="modalEtiqueta.producto"
    />

    <!-- Componente de Confirmación Global -->
    <ConfirmDialog></ConfirmDialog>
  </div>
</template>

<script setup>
import { ref, watch, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useQuery, useQueryClient, keepPreviousData } from '@tanstack/vue-query'
import { getProductos, getInventarioResumen, updateProducto, deleteProducto } from '../../../services/productos'
import { resolveQueryState, isAbortError } from '../../../composables/useQueryState'
import QueryBanner from '../../../components/common/QueryBanner.vue'
import TableSkeleton from '../../../components/common/TableSkeleton.vue'
import { getHistorialMovimientos } from '../../../services/inventarioMovimientos'
import { getPaquetesByProducto, registrarMermaPaquete, updatePaquetePrecio, actualizarPreciosPaquetesProducto } from '../../../services/paquetes'
import { formatCurrency } from '../../../utils/calculations'
import { handleError, showSuccess, showWarning } from '../../../utils/errorHandler'
import { useConfirm } from "primevue/useconfirm"
import ProductFormDialog from '../../../components/inventory/ProductFormDialog.vue'
import ProductLabelModal from '../../../components/inventory/ProductLabelModal.vue'
import { useCompanyStore } from '../../../stores/companyStore'
import { useBusinessStore } from '../../../stores/businessStore'

const companyStore = useCompanyStore()
const businessStore = useBusinessStore()
const queryClient = useQueryClient()

import { Package, Plus, Search, QrCode, Pencil, Trash2, Printer, RefreshCw } from 'lucide-vue-next'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import InputNumber from 'primevue/inputnumber'
import Dialog from 'primevue/dialog'
import Select from 'primevue/select'
import ConfirmDialog from 'primevue/confirmdialog'

// Router
const router = useRouter()

// Servicios de PrimeVue
const confirm = useConfirm()

// Estados
const activeTab = ref('0')
const switchToHistorial = () => {
  activeTab.value = '1'
  fetchHistorial()
}
const formatStock = (val) =>
  Number(val || 0).toLocaleString('es-NI', { minimumFractionDigits: 0, maximumFractionDigits: 3 })

const isFractionalUnit = (prod) => {
  const unit = (prod?.unidad_medida || '').toLowerCase()
  return ['PESO', 'PAQUETE'].includes(prod?.tipo_venta) || ['lbs', 'kg', 'g', 'gr', 'oz', 'l', 'lt', 'ml', 'm', 'mt'].includes(unit)
}

const stockBajoUmbral = computed(() => {
  const configured = Number(businessStore.settings?.stockBajoUmbral)
  return Number.isFinite(configured) && configured > 0 ? configured : 6
})

onMounted(() => {
  businessStore.fetchSettings().catch(() => {})
})

const getStockVisual = (stock, tipoVenta = null) => {
  if (tipoVenta === 'SERVICIO') {
    return { label: 'Servicio / Envío', pct: '100%', bar: '#23235B', tint: '#E8EAF8', ink: '#23235B' }
  }
  const n = Number(stock || 0)
  const umbral = stockBajoUmbral.value
  const criticoUmbral = Math.max(1, Math.floor(umbral / 2))
  if (n < 0) return { label: 'Stock negativo (pendiente compra)', pct: '0%', bar: '#B5381F', tint: '#FDE9E3', ink: '#9B2C1F' }
  if (n === 0) return { label: 'Agotado', pct: '0%', bar: '#B5381F', tint: '#FDE9E3', ink: '#9B2C1F' }
  if (n <= criticoUmbral) return { label: 'Crítico', pct: '15%', bar: '#B5381F', tint: '#FDE9E3', ink: '#9B2C1F' }
  if (n <= umbral) return { label: 'Stock bajo', pct: '35%', bar: '#C2700C', tint: '#FFF1E0', ink: '#8A4B00' }
  const pct = Math.min(100, Math.max(25, Math.round((n / 20) * 100)))
  return { label: 'Disponible', pct: `${pct}%`, bar: '#17714A', tint: '#E3F6EC', ink: '#17714A' }
}
const busqueda = ref('')
const debouncedBusqueda = ref('')
const filtroCategoria = ref(null)
const currentPage = ref(0)
const rowsPerPage = ref(20)
const sortField = ref('created_at')
const sortOrder = ref(-1)
const guardando = ref(false)

let searchDebounceTimer = null
watch(busqueda, (val) => {
  if (searchDebounceTimer) clearTimeout(searchDebounceTimer)
  searchDebounceTimer = setTimeout(() => {
    debouncedBusqueda.value = val
    currentPage.value = 0
  }, 300)
})

watch(filtroCategoria, () => {
  currentPage.value = 0
})

const productosQuery = useQuery({
  queryKey: ['productos', computed(() => companyStore.activeCompanyId), debouncedBusqueda, filtroCategoria, currentPage, rowsPerPage, sortField, sortOrder],
  placeholderData: keepPreviousData,
  queryFn: async ({ signal }) => {
    try {
      return await getProductos({
        search: debouncedBusqueda.value,
        categoria: filtroCategoria.value,
        orderBy: sortField.value || 'created_at',
        ascending: sortOrder.value === 1,
        limit: rowsPerPage.value,
        offset: currentPage.value * rowsPerPage.value,
        signal
      })
    } catch (err) {
      if (!isAbortError(err)) handleError(err, 'No se pudieron cargar los productos')
      throw err
    }
  }
})

const resumenQuery = useQuery({
  queryKey: ['inventario-resumen', computed(() => companyStore.activeCompanyId), debouncedBusqueda, filtroCategoria, stockBajoUmbral],
  placeholderData: keepPreviousData,
  queryFn: ({ signal }) => getInventarioResumen({
    search: debouncedBusqueda.value,
    categoria: filtroCategoria.value,
    lowStockThreshold: stockBajoUmbral.value,
    signal
  })
})

const productosRes = productosQuery.data
const resumenRes = resumenQuery.data
const productosState = resolveQueryState(productosQuery, { isEmpty: (d) => !d?.data?.length })
const resumenState = resolveQueryState(resumenQuery, { isEmpty: () => false })

const productos = computed(() => productosRes.value?.data || [])
const totalProductos = computed(() => resumenRes.value?.totalProductos ?? productosRes.value?.total ?? 0)
const metricas = computed(() => ({
  stockTotal: resumenRes.value?.stockTotal || 0,
  valorTotal: resumenRes.value?.valorTotal || 0,
  inversionTotal: resumenRes.value?.inversionTotal || 0,
  gananciaProyectada: resumenRes.value?.gananciaProyectada || 0,
  bajoStock: resumenRes.value?.bajoStock || 0
}))
const todasLasCategorias = computed(() => resumenRes.value?.categorias || [])

const onPage = (event) => {
  currentPage.value = event.page
  rowsPerPage.value = event.rows
}

const onSort = (event) => {
  if (event.sortField) {
    sortField.value = event.sortField
    sortOrder.value = event.sortOrder
    currentPage.value = 0
  }
}

const movimientos = ref([])
const busquedaHistorial = ref('')
const loadingHistorial = ref(false)

// Estados para Modales de Paquetes y Merma
const modalPaquetes = ref({
  visible: false,
  producto: null,
  paquetes: [],
  loading: false,
  syncing: false
})

const selectedPackages = ref([])

const modalEditarPrecio = ref({
  visible: false,
  paquete: null,
  precioPorUnidad: 0,
  precioTotal: 0,
  saving: false
})

const modalMerma = ref({
  visible: false,
  paquete: null,
  motivo: '',
  saving: false
})

// Estado para Modal de Etiqueta
const modalEtiqueta = ref({ visible: false, producto: null })

const abrirModalEtiqueta = (producto) => {
  modalEtiqueta.value = {
    visible: true,
    producto
  }
}

// Helpers de Paquetes
const getEstadoSeverity = (estado) => ({
  DISPONIBLE: 'success',
  VENDIDO: 'info',
  ANULADO: 'warn',
  DEVUELTO: 'secondary',
  MERMA: 'danger'
}[estado] || 'info')

const getTipoVentaLabel = (tipo) => ({
  UNIDAD: 'Unidad',
  PESO: 'Peso (Granel)',
  PAQUETE: 'Paquete',
  SERVICIO: 'Servicio / Envío'
}[tipo] || 'Unidad')

const getTipoVentaSeverity = (tipo) => ({
  UNIDAD: 'secondary',
  PESO: 'info',
  PAQUETE: 'success',
  SERVICIO: 'info'
}[tipo] || 'secondary')

const abrirModalVerPaquetes = async (producto) => {
  modalPaquetes.value.producto = producto
  modalPaquetes.value.paquetes = []
  selectedPackages.value = []
  modalPaquetes.value.visible = true
  await cargarPaquetes()
}

const cargarPaquetes = async () => {
  const prod = modalPaquetes.value.producto
  if (!prod) return
  try {
    modalPaquetes.value.loading = true
    const data = await getPaquetesByProducto(prod.id)
    modalPaquetes.value.paquetes = data
  } catch (err) {
    handleError(err, 'Error al cargar paquetes')
  } finally {
    modalPaquetes.value.loading = false
  }
}

const confirmarMermaPaquete = (paquete) => {
  modalMerma.value.paquete = paquete
  modalMerma.value.motivo = ''
  modalMerma.value.saving = false
  modalMerma.value.visible = true
}

const abrirEditarPrecioPaquete = (paquete) => {
  modalEditarPrecio.value.paquete = paquete
  modalEditarPrecio.value.precioPorUnidad = Number(paquete.precio_por_unidad || modalPaquetes.value.producto?.precio || 0)
  modalEditarPrecio.value.precioTotal = Number(paquete.precio_total || 0)
  modalEditarPrecio.value.saving = false
  modalEditarPrecio.value.visible = true
}

const calcularTotalPaqueteIndividual = () => {
  const pkg = modalEditarPrecio.value.paquete
  if (!pkg) return
  const p = Number(pkg.peso || 0)
  const u = Number(modalEditarPrecio.value.precioPorUnidad || 0)
  modalEditarPrecio.value.precioTotal = Number((p * u).toFixed(2))
}

const guardarPrecioPaqueteIndividual = async () => {
  const pkg = modalEditarPrecio.value.paquete
  if (!pkg) return

  const nuevoPrecio = Number(modalEditarPrecio.value.precioPorUnidad)
  if (isNaN(nuevoPrecio) || nuevoPrecio <= 0) {
    handleError(new Error('El precio unitario debe ser mayor a cero'))
    return
  }

  const nuevoTotal = Number((Number(pkg.peso) * nuevoPrecio).toFixed(2))

  try {
    modalEditarPrecio.value.saving = true
    await updatePaquetePrecio(pkg.id, {
      precioPorUnidad: nuevoPrecio,
      precioTotal: nuevoTotal
    })
    showSuccess(`Precio del paquete ${pkg.sub_codigo} actualizado a ${formatCurrency(nuevoTotal)}`)
    modalEditarPrecio.value.visible = false
    await cargarPaquetes()
  } catch (err) {
    handleError(err, 'Error al actualizar el precio del paquete')
  } finally {
    modalEditarPrecio.value.saving = false
  }
}

const confirmarActualizarPreciosMasivo = () => {
  const prod = modalPaquetes.value.producto
  if (!prod) return

  const paquetesDisponibles = modalPaquetes.value.paquetes.filter(p => p.estado === 'DISPONIBLE')
  if (paquetesDisponibles.length === 0) {
    showWarning('No hay paquetes disponibles para actualizar.')
    return
  }

  confirm.require({
    message: `¿Deseas actualizar los ${paquetesDisponibles.length} paquetes disponibles al precio actual del producto (${formatCurrency(prod.precio)} / ${prod.unidad_medida || 'lb'})? Los precios totales se recalcularán automáticamente según el peso de cada uno.`,
    header: 'Sincronizar Precios de Paquetes',
    icon: 'pi pi-exclamation-triangle',
    acceptClass: 'p-button-warning',
    acceptLabel: 'Sí, sincronizar',
    rejectLabel: 'Cancelar',
    accept: async () => {
      try {
        modalPaquetes.value.syncing = true
        const res = await actualizarPreciosPaquetesProducto(prod.id, prod.precio)
        showSuccess(`Se actualizaron ${res.count} paquetes disponibles con éxito.`)
        await cargarPaquetes()
      } catch (err) {
        handleError(err, 'Error al sincronizar precios de paquetes')
      } finally {
        modalPaquetes.value.syncing = false
      }
    }
  })
}

const guardarMermaPaquete = async () => {
  const pkg = modalMerma.value.paquete
  if (!pkg) return
  try {
    modalMerma.value.saving = true
    await registrarMermaPaquete(pkg.id, modalMerma.value.motivo)
    showSuccess(`Paquete ${pkg.sub_codigo} registrado como merma.`)
    modalMerma.value.visible = false
    await cargarPaquetes()
    await fetchProductos()
    await cargarMetricasYCategorias()
  } catch (err) {
    handleError(err, 'Error al registrar merma de paquete')
  } finally {
    modalMerma.value.saving = false
  }
}

const imprimirEtiquetaPaquete = (paquete) => {
  imprimirEtiquetasMasivo([paquete])
}

const imprimirSeleccionados = () => {
  imprimirEtiquetasMasivo(selectedPackages.value)
}

const imprimirEtiquetasMasivo = (paquetesSeleccionados) => {
  if (!paquetesSeleccionados || paquetesSeleccionados.length === 0) return

  const prod = modalPaquetes.value.producto
  const printWindow = window.open('', '_blank')
  
  let labelHTML = ''
  
  paquetesSeleccionados.forEach((paquete, index) => {
    labelHTML += `
      <div class="label-container">
        <div style="width:100%">
          <div class="business-name">CARNICERÍA MARÍA FÉLIX</div>
          <h2 class="title">${prod.nombre}</h2>
          <div class="peso">${Number(paquete.peso).toFixed(2)} ${prod.unidad_medida || 'lbs'}</div>
          <div class="precio">TOTAL: C$${Number(paquete.precio_total).toFixed(2)}</div>
        </div>
        <div class="barcode-wrapper">
          <svg class="barcode-svg" data-code="${paquete.codigo_barras}"></svg>
        </div>
      </div>
    `
    if (index < paquetesSeleccionados.length - 1) {
      labelHTML += '<div class="page-break"></div>'
    }
  })

  const html = `
    <html>
      <head>
        <title>Etiquetas Carnicería María Félix</title>
        <script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.5/dist/JsBarcode.all.min.js"><\/script>
        <style>
          @page {
            size: 56.0mm 38.0mm;
            margin: 0;
          }
          @media print {
            .page-break {
              page-break-after: always;
              break-after: page;
              clear: both;
            }
          }
          body {
            margin: 0;
            padding: 0;
            background: #fff;
            -webkit-print-color-adjust: exact;
          }
          .label-container {
            width: 56.0mm;
            height: 38.0mm;
            box-sizing: border-box;
            padding: 1.2mm 2mm;
            text-align: center;
            font-family: Arial, Helvetica, sans-serif;
            overflow: hidden;
            display: flex;
            flex-direction: column;
            justify-content: center;
            align-items: center;
            gap: 1mm;
          }
          .business-name {
            font-size: 7.5px;
            font-weight: 900;
            text-transform: uppercase;
            letter-spacing: normal;
            white-space: nowrap;
            border-bottom: 1px solid #000;
            padding-bottom: 1px;
            margin-bottom: 1px;
            width: 100%;
          }
          .title {
            font-size: 13px;
            font-weight: 900;
            margin: 1px 0 2px 0;
            text-transform: uppercase;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            width: 100%;
            line-height: 1.1;
          }
          .peso {
            font-size: 23px;
            font-weight: 900;
            margin: 1px 0 0 0;
            font-family: Arial, sans-serif;
            line-height: 1;
          }
          .precio {
            font-size: 14px;
            font-weight: 900;
            margin: 1px 0 0 0;
          }
          .barcode-wrapper {
            display: flex;
            flex-direction: column;
            align-items: center;
            width: 100%;
            overflow: hidden;
          }
          .barcode-svg {
            height: 24px;
            max-width: 95%;
          }
        </style>
      </head>
      <body>
        ${labelHTML}
        <script>
          window.onload = function() {
            const elms = document.querySelectorAll('.barcode-svg');
            elms.forEach(svg => {
              const code = svg.getAttribute('data-code');
              JsBarcode(svg, code, {
                format: "CODE128",
                lineColor: "#000",
                width: 1.3,
                height: 22,
                displayValue: true,
                fontSize: 8.5,
                fontOptions: "bold",
                font: "Arial",
                margin: 0
              });
            });
            setTimeout(function() {
              window.print();
              setTimeout(function() { window.close(); }, 500);
            }, 300);
          }
        <\/script>
      </body>
    </html>
  `
  printWindow.document.open()
  printWindow.document.write(html)
  printWindow.document.close()
}

const navegarAEmpacar = (producto) => {
  router.push({ name: 'Empaquetar', query: { productoId: producto.id } })
}

// Computados
const movimientosFiltrados = computed(() => {
  if (!busquedaHistorial.value) return movimientos.value
  const q = busquedaHistorial.value.toLowerCase()
  return movimientos.value.filter(m => 
    m.producto_nombre?.toLowerCase().includes(q) || 
    m.motivo?.toLowerCase().includes(q) ||
    m.tipo?.toLowerCase().includes(q)
  )
})

const modal = ref({ visible: false, modo: 'crear', producto: {} })

const modalEntrada = ref({ visible: false, producto: null, cantidad: 1 })

// Funciones
const fetchProductos = () => {
  queryClient.invalidateQueries({ queryKey: ['productos'] })
}

const fetchHistorial = async () => {
  try {
    loadingHistorial.value = true
    const data = await getHistorialMovimientos({ limit: 50 })
    movimientos.value = data
  } catch (err) {
    console.error(err)
  } finally {
    loadingHistorial.value = false
  }
}

const cargarMetricasYCategorias = () => {
  queryClient.invalidateQueries({ queryKey: ['inventario-resumen'] })
}

const formatFecha = (fecha) => {
  if (!fecha) return ''
  return new Date(fecha).toLocaleString('es-NI', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

const abrirModal = (modo, producto = null) => {
  modal.value = { 
    visible: true, 
    modo, 
    producto: producto ? { ...producto } : {} 
  }
}

const abrirModalEntrada = (producto) => {
  modalEntrada.value = {
    visible: true,
    producto,
    cantidad: 1
  }
}

const guardarEntradaStock = async () => {
  if (!modalEntrada.value.producto) return
  const cantidadCheck = Number(modalEntrada.value.cantidad || 0)
  if (!Number.isFinite(cantidadCheck) || cantidadCheck <= 0) {
    showWarning('Ingresa una cantidad mayor a 0')
    return
  }

  try {
    guardando.value = true
    const id = modalEntrada.value.producto.id
    const prod = modalEntrada.value.producto
    
    const cantidad = Number(modalEntrada.value.cantidad)
    const updateData = { ...prod }

    if (companyStore.isMotoTech) {
      updateData.stock = Math.round((Number(prod.stock || 0) + cantidad) * 1000) / 1000
    } else {
      delete updateData.stock
      updateData.stock_granel = Math.round((Number(prod.stock_granel || 0) + cantidad) * 1000) / 1000
    }
    
    await updateProducto(id, updateData)
    
    showSuccess(`Se agregaron ${formatStock(cantidad)} ${prod.unidad_medida || 'unidades'} a ${prod.nombre}`)
    modalEntrada.value.visible = false
    fetchProductos()
    cargarMetricasYCategorias()
    fetchHistorial() // Actualizar historial
  } catch (err) {
    handleError(err, 'Error al actualizar el stock')
  } finally {
    guardando.value = false
  }
}

const onProductSaved = () => {
    fetchProductos()
    cargarMetricasYCategorias()
    fetchHistorial() // Actualizar historial
}

const confirmarEliminar = (producto) => {
  confirm.require({
    message: `¿Estás seguro de eliminar "${producto.nombre}"? Esta acción no se puede deshacer.`,
    header: 'Confirmar Eliminación',
    icon: 'pi pi-exclamation-triangle',
    rejectProps: {
        label: 'Cancelar',
        severity: 'secondary',
        outlined: true
    },
    acceptProps: {
        label: 'Eliminar',
        severity: 'danger'
    },
    accept: async () => {
      try {
        await deleteProducto(producto.id)
        showSuccess('Producto eliminado')
        fetchProductos()
        cargarMetricasYCategorias()
        fetchHistorial() // Actualizar historial
      } catch (err) {
        handleError(err)
      }
    }
  })
}

</script>
