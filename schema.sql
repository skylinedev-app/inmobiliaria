-- =====================================================================
--  Plano Vivo · Esquema MySQL 8 (InnoDB, utf8mb4)
--  Propuesta inicial. Dinero en COP con DECIMAL(14,2).
--  Convenciones:
--    * Toda tabla sincronizable lleva `version` y `actualizado_en`.
--    * `eventos.seq` es el cursor de sincronización (delta) y la bitácora.
--    * Las operaciones hechas sin conexión llegan con un `uuid` generado en
--      el dispositivo: si se reenvían, no se duplican (idempotencia).
-- =====================================================================

SET NAMES utf8mb4;
SET time_zone = '-05:00';

-- ---------------------------------------------------------------------
-- 1. Personas y organizaciones
-- ---------------------------------------------------------------------

CREATE TABLE usuarios (
  id               BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tipo_documento   ENUM('CC','CE','NIT','PAS','PPT') NOT NULL DEFAULT 'CC',
  documento        VARCHAR(20)  NOT NULL,
  nombres          VARCHAR(80)  NOT NULL,
  apellidos        VARCHAR(80)  NOT NULL,
  email            VARCHAR(120) NOT NULL,
  telefono         VARCHAR(20)  NOT NULL,
  password_hash    VARCHAR(255) NOT NULL,          -- password_hash() de PHP
  foto_url         VARCHAR(255) NULL,
  rut_url          VARCHAR(255) NULL,              -- vendedores independientes
  acepta_datos_en  DATETIME     NULL,              -- autorización Ley 1581
  estado           ENUM('pendiente','activo','suspendido') NOT NULL DEFAULT 'pendiente',
  ultimo_acceso    DATETIME     NULL,
  creado_en        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado_en   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_usuario_email (email),
  UNIQUE KEY uq_usuario_doc (tipo_documento, documento)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Promotores (dueño del proyecto) e inmobiliarias comparten tabla.
CREATE TABLE organizaciones (
  id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tipo                ENUM('promotor','inmobiliaria') NOT NULL,
  nit                 VARCHAR(20)  NOT NULL,
  razon_social        VARCHAR(150) NOT NULL,
  nombre_comercial    VARCHAR(120) NOT NULL,
  representante_legal VARCHAR(120) NULL,
  email               VARCHAR(120) NOT NULL,
  telefono            VARCHAR(20)  NOT NULL,
  whatsapp            VARCHAR(20)  NULL,
  direccion           VARCHAR(180) NULL,
  municipio           VARCHAR(80)  NULL,
  departamento        VARCHAR(80)  NULL,
  sitio_web           VARCHAR(180) NULL,
  logo_url            VARCHAR(255) NULL,
  color_marca         CHAR(7)      NULL,
  camara_comercio_url VARCHAR(255) NULL,
  rut_url             VARCHAR(255) NULL,
  -- Políticas por defecto de la inmobiliaria
  margen_tipo         ENUM('porcentaje','valor') NOT NULL DEFAULT 'porcentaje',
  margen_valor        DECIMAL(14,2) NOT NULL DEFAULT 0,
  comision_vendedor_pct DECIMAL(5,2) NOT NULL DEFAULT 0,
  permite_sobreprecio TINYINT(1)   NOT NULL DEFAULT 1,  -- vendedor puede subir precio
  descuento_max_pct   DECIMAL(5,2) NOT NULL DEFAULT 0,  -- cuánto puede bajar el vendedor
  muestra_contacto    TINYINT(1)   NOT NULL DEFAULT 1,  -- otras inmobiliarias ven quién separó
  estado              ENUM('pendiente','activa','suspendida') NOT NULL DEFAULT 'pendiente',
  creado_en           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado_en      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_org_nit (nit)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Un usuario puede pertenecer a varias organizaciones con roles distintos.
CREATE TABLE organizacion_miembros (
  id                 BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  organizacion_id    BIGINT UNSIGNED NOT NULL,
  usuario_id         BIGINT UNSIGNED NOT NULL,
  rol                ENUM('admin','gerente','coordinador','asesor','independiente') NOT NULL,
  comision_pct       DECIMAL(5,2) NULL,         -- NULL = usa la de la organización
  meta_mensual       DECIMAL(14,2) NULL,
  invitado_por       BIGINT UNSIGNED NULL,
  estado             ENUM('invitado','solicitado','activo','retirado') NOT NULL DEFAULT 'solicitado',
  desde              DATE NULL,
  hasta              DATE NULL,
  UNIQUE KEY uq_miembro (organizacion_id, usuario_id),
  KEY ix_miembro_usuario (usuario_id),
  CONSTRAINT fk_mie_org FOREIGN KEY (organizacion_id) REFERENCES organizaciones(id),
  CONSTRAINT fk_mie_usu FOREIGN KEY (usuario_id)      REFERENCES usuarios(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- 2. Proyectos, lotes y afiliaciones
-- ---------------------------------------------------------------------

CREATE TABLE proyectos (
  id                 BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  promotor_id        BIGINT UNSIGNED NOT NULL,
  nombre             VARCHAR(120) NOT NULL,
  slug               VARCHAR(140) NOT NULL,
  descripcion        TEXT NULL,
  municipio          VARCHAR(80)  NOT NULL,
  departamento       VARCHAR(80)  NOT NULL,
  centro_lat         DECIMAL(10,7) NOT NULL,
  centro_lng         DECIMAL(10,7) NOT NULL,
  zoom               DECIMAL(4,2)  NOT NULL DEFAULT 16.5,
  rotacion           DECIMAL(5,2)  NOT NULL DEFAULT 0,
  limite_geojson     JSON NULL,                 -- polígono del predio
  vias_geojson       JSON NULL,                 -- vías internas, zonas comunes
  ortofoto_url       VARCHAR(255) NULL,         -- foto de dron propia (sirve sin conexión)
  ortofoto_esquinas  JSON NULL,                 -- 4 esquinas [lng,lat]
  -- Reglas comerciales
  horas_separacion   SMALLINT UNSIGNED NOT NULL DEFAULT 48,
  max_separaciones_vendedor TINYINT UNSIGNED NOT NULL DEFAULT 3,
  valor_separacion   DECIMAL(14,2) NULL,
  cuota_inicial_pct  DECIMAL(5,2)  NULL,
  afiliacion_abierta TINYINT(1) NOT NULL DEFAULT 1,
  estado             ENUM('borrador','preventa','venta','cerrado') NOT NULL DEFAULT 'borrador',
  version            INT UNSIGNED NOT NULL DEFAULT 1,
  creado_en          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado_en     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_proyecto_slug (slug),
  CONSTRAINT fk_pro_promotor FOREIGN KEY (promotor_id) REFERENCES organizaciones(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE lotes (
  id                 BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  proyecto_id        BIGINT UNSIGNED NOT NULL,
  codigo             VARCHAR(20)  NOT NULL,     -- "B-04"
  etapa              VARCHAR(40)  NULL,
  manzana            VARCHAR(20)  NULL,
  area_m2            DECIMAL(10,2) NOT NULL,
  frente_m           DECIMAL(8,2)  NULL,
  fondo_m            DECIMAL(8,2)  NULL,
  geometria          JSON NOT NULL,             -- GeoJSON Polygon que se envía al cliente
  poligono           POLYGON SRID 4326 NULL,    -- opcional: consultas espaciales
  matricula_inmobiliaria VARCHAR(30) NULL,
  atributos          JSON NULL,                 -- vista, topografía, servicios, esquinero...
  precio_dueno       DECIMAL(14,2) NOT NULL,    -- precio 1: lo que pide el dueño
  estado             ENUM('disponible','presep','verificando','separado','negociacion','vendido','bloqueado')
                     NOT NULL DEFAULT 'disponible',
  separacion_id      BIGINT UNSIGNED NULL,      -- separación vigente
  version            INT UNSIGNED NOT NULL DEFAULT 1,
  actualizado_en     DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_lote_codigo (proyecto_id, codigo),
  KEY ix_lote_estado (proyecto_id, estado),
  CONSTRAINT fk_lot_pro FOREIGN KEY (proyecto_id) REFERENCES proyectos(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE lote_precio_dueno_historial (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  lote_id     BIGINT UNSIGNED NOT NULL,
  precio      DECIMAL(14,2) NOT NULL,
  usuario_id  BIGINT UNSIGNED NOT NULL,
  creado_en   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_lpdh_lote (lote_id, creado_en),
  CONSTRAINT fk_lpdh_lote FOREIGN KEY (lote_id) REFERENCES lotes(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Inmobiliaria suscrita a un proyecto: el "punto de venta".
CREATE TABLE proyecto_afiliaciones (
  id                 BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  proyecto_id        BIGINT UNSIGNED NOT NULL,
  inmobiliaria_id    BIGINT UNSIGNED NOT NULL,
  estado             ENUM('solicitada','aprobada','suspendida','terminada') NOT NULL DEFAULT 'solicitada',
  margen_tipo        ENUM('porcentaje','valor') NOT NULL DEFAULT 'porcentaje',
  margen_valor       DECIMAL(14,2) NOT NULL DEFAULT 0,      -- precio 2 = dueño + margen
  comision_promotor_pct DECIMAL(5,2) NULL,                   -- si el promotor paga comisión
  tarifa_plataforma  DECIMAL(14,2) NULL,                     -- cobro futuro por suscribirse
  aprobada_por       BIGINT UNSIGNED NULL,
  aprobada_en        DATETIME NULL,
  creado_en          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_afiliacion (proyecto_id, inmobiliaria_id),
  CONSTRAINT fk_afi_pro FOREIGN KEY (proyecto_id)     REFERENCES proyectos(id),
  CONSTRAINT fk_afi_inm FOREIGN KEY (inmobiliaria_id) REFERENCES organizaciones(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Excepciones de precio 2 por lote (si no hay fila, se aplica el margen de la afiliación).
CREATE TABLE precios_inmobiliaria (
  id               BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  lote_id          BIGINT UNSIGNED NOT NULL,
  inmobiliaria_id  BIGINT UNSIGNED NOT NULL,
  precio           DECIMAL(14,2) NOT NULL,
  vigente_desde    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  version          INT UNSIGNED NOT NULL DEFAULT 1,
  UNIQUE KEY uq_precio_inm (lote_id, inmobiliaria_id),
  CONSTRAINT fk_pin_lote FOREIGN KEY (lote_id)         REFERENCES lotes(id),
  CONSTRAINT fk_pin_inm  FOREIGN KEY (inmobiliaria_id) REFERENCES organizaciones(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Precio 3: lo que el vendedor le ofrece a su cliente.
CREATE TABLE precios_vendedor (
  id               BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  lote_id          BIGINT UNSIGNED NOT NULL,
  vendedor_id      BIGINT UNSIGNED NOT NULL,      -- organizacion_miembros.id
  precio           DECIMAL(14,2) NOT NULL,
  motivo           VARCHAR(160) NULL,
  valido_hasta     DATE NULL,
  version          INT UNSIGNED NOT NULL DEFAULT 1,
  actualizado_en   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_precio_vend (lote_id, vendedor_id),
  CONSTRAINT fk_pve_lote FOREIGN KEY (lote_id)     REFERENCES lotes(id),
  CONSTRAINT fk_pve_vend FOREIGN KEY (vendedor_id) REFERENCES organizacion_miembros(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- 3. Clientes, separaciones, ventas, pagos y comisiones
-- ---------------------------------------------------------------------

-- Cada inmobiliaria ve solo sus clientes.
CREATE TABLE clientes (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  inmobiliaria_id   BIGINT UNSIGNED NOT NULL,
  vendedor_id       BIGINT UNSIGNED NULL,
  tipo_documento    ENUM('CC','CE','NIT','PAS','PPT') NULL,
  documento         VARCHAR(20)  NULL,
  nombre            VARCHAR(150) NOT NULL,
  telefono          VARCHAR(20)  NULL,
  email             VARCHAR(120) NULL,
  origen            ENUM('referido','redes','valla','feria','web','otro') NULL,
  notas             TEXT NULL,
  acepta_datos_en   DATETIME NULL,
  uuid              CHAR(36) NOT NULL,           -- creado también sin conexión
  creado_en         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_cliente_uuid (uuid),
  KEY ix_cliente_inm (inmobiliaria_id),
  CONSTRAINT fk_cli_inm FOREIGN KEY (inmobiliaria_id) REFERENCES organizaciones(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE separaciones (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  uuid              CHAR(36) NOT NULL,           -- idempotencia de la cola offline
  lote_id           BIGINT UNSIGNED NOT NULL,
  inmobiliaria_id   BIGINT UNSIGNED NOT NULL,
  vendedor_id       BIGINT UNSIGNED NOT NULL,
  cliente_id        BIGINT UNSIGNED NULL,
  precio_ofrecido   DECIMAL(14,2) NULL,
  valor_separacion  DECIMAL(14,2) NULL,
  inicia_en         DATETIME NOT NULL,
  vence_en          DATETIME NOT NULL,
  -- pre: la hizo el vendedor (vence en horas_separacion); verificando: hay pago reportado, no vence;
  -- activa: la confirmó la inmobiliaria (única que separa de verdad)
  estado            ENUM('pre','verificando','activa','vencida','liberada','convertida','rechazada') NOT NULL DEFAULT 'pre',
  confirmada_por    BIGINT UNSIGNED NULL,          -- usuario de la inmobiliaria
  confirmada_en     DATETIME NULL,
  origen            ENUM('en_linea','sin_conexion') NOT NULL DEFAULT 'en_linea',
  creada_en_dispositivo DATETIME NULL,           -- hora local del vendedor
  motivo_rechazo    VARCHAR(200) NULL,
  creado_en         DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_sep_uuid (uuid),
  KEY ix_sep_lote (lote_id, estado),
  KEY ix_sep_vence (estado, vence_en),
  KEY ix_sep_vendedor (vendedor_id, creado_en),
  CONSTRAINT fk_sep_lote FOREIGN KEY (lote_id)         REFERENCES lotes(id),
  CONSTRAINT fk_sep_inm  FOREIGN KEY (inmobiliaria_id) REFERENCES organizaciones(id),
  CONSTRAINT fk_sep_vend FOREIGN KEY (vendedor_id)     REFERENCES organizacion_miembros(id),
  CONSTRAINT fk_sep_cli  FOREIGN KEY (cliente_id)      REFERENCES clientes(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Otras inmobiliarias interesadas en un lote ya separado.
CREATE TABLE lista_espera (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  lote_id           BIGINT UNSIGNED NOT NULL,
  inmobiliaria_id   BIGINT UNSIGNED NOT NULL,
  vendedor_id       BIGINT UNSIGNED NOT NULL,
  nota              VARCHAR(200) NULL,
  estado            ENUM('esperando','notificado','cancelado') NOT NULL DEFAULT 'esperando',
  creado_en         DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_espera_lote (lote_id, estado, creado_en),
  CONSTRAINT fk_esp_lote FOREIGN KEY (lote_id) REFERENCES lotes(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- La venta congela los tres precios del momento.
CREATE TABLE ventas (
  id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  uuid                CHAR(36) NOT NULL,
  lote_id             BIGINT UNSIGNED NOT NULL,
  separacion_id       BIGINT UNSIGNED NULL,
  inmobiliaria_id     BIGINT UNSIGNED NOT NULL,
  vendedor_id         BIGINT UNSIGNED NOT NULL,
  cliente_id          BIGINT UNSIGNED NOT NULL,
  precio_dueno        DECIMAL(14,2) NOT NULL,   -- precio 1
  precio_inmobiliaria DECIMAL(14,2) NOT NULL,   -- precio 2
  precio_final        DECIMAL(14,2) NOT NULL,   -- precio 3 (lo que paga el cliente)
  forma_pago          ENUM('contado','cuotas','credito','mixto') NOT NULL,
  estado              ENUM('negociacion','promesa','pagando','escriturada','desistida') NOT NULL DEFAULT 'negociacion',
  fecha_promesa       DATE NULL,
  fecha_escritura     DATE NULL,
  creado_en           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado_en      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_venta_uuid (uuid),
  KEY ix_venta_inm_fecha (inmobiliaria_id, creado_en),
  KEY ix_venta_vend_fecha (vendedor_id, creado_en),
  CONSTRAINT fk_ven_lote FOREIGN KEY (lote_id)         REFERENCES lotes(id),
  CONSTRAINT fk_ven_inm  FOREIGN KEY (inmobiliaria_id) REFERENCES organizaciones(id),
  CONSTRAINT fk_ven_vend FOREIGN KEY (vendedor_id)     REFERENCES organizacion_miembros(id),
  CONSTRAINT fk_ven_cli  FOREIGN KEY (cliente_id)      REFERENCES clientes(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE pagos (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  uuid            CHAR(36) NOT NULL,
  venta_id        BIGINT UNSIGNED NOT NULL,
  concepto        ENUM('separacion','cuota_inicial','cuota','saldo','otro') NOT NULL,
  valor           DECIMAL(14,2) NOT NULL,
  fecha           DATE NOT NULL,
  metodo          ENUM('wompi','transferencia','consignacion','efectivo','nequi','daviplata','otro') NOT NULL,
  recibido_por    ENUM('inmobiliaria','vendedor') NOT NULL DEFAULT 'inmobiliaria',
  estado          ENUM('pendiente','verificado','rechazado','devuelto') NOT NULL DEFAULT 'pendiente',
  soporte_url     VARCHAR(255) NULL,             -- foto del comprobante
  transaccion_id  BIGINT UNSIGNED NULL,          -- transacciones_pasarela si fue con QR
  registrado_por  BIGINT UNSIGNED NOT NULL,
  verificado_por  BIGINT UNSIGNED NULL,          -- usuario de la inmobiliaria
  verificado_en   DATETIME NULL,
  creado_en       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_pago_uuid (uuid),
  KEY ix_pago_venta (venta_id),
  CONSTRAINT fk_pag_venta FOREIGN KEY (venta_id) REFERENCES ventas(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Una fila por beneficiario: inmobiliaria, vendedor, coordinador...
CREATE TABLE comisiones (
  id               BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  venta_id         BIGINT UNSIGNED NOT NULL,
  beneficiario     ENUM('inmobiliaria','vendedor','coordinador','referido') NOT NULL,
  organizacion_id  BIGINT UNSIGNED NULL,
  miembro_id       BIGINT UNSIGNED NULL,
  concepto         ENUM('margen','porcentaje','sobreprecio','bono') NOT NULL,
  base             DECIMAL(14,2) NOT NULL,
  porcentaje       DECIMAL(5,2)  NULL,
  valor            DECIMAL(14,2) NOT NULL,
  estado           ENUM('proyectada','causada','pagada','anulada') NOT NULL DEFAULT 'proyectada',
  causada_en       DATE NULL,                     -- p. ej. al firmar promesa
  pagada_en        DATE NULL,
  KEY ix_com_venta (venta_id),
  KEY ix_com_miembro (miembro_id, estado),
  CONSTRAINT fk_com_venta FOREIGN KEY (venta_id) REFERENCES ventas(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE documentos (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  entidad       ENUM('proyecto','lote','venta','cliente','organizacion') NOT NULL,
  entidad_id    BIGINT UNSIGNED NOT NULL,
  tipo          VARCHAR(60) NOT NULL,           -- plano, licencia, certificado de tradición, promesa...
  nombre        VARCHAR(160) NOT NULL,
  url           VARCHAR(255) NOT NULL,
  bytes         INT UNSIGNED NULL,
  disponible_offline TINYINT(1) NOT NULL DEFAULT 0,
  subido_por    BIGINT UNSIGNED NOT NULL,
  creado_en     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_doc_entidad (entidad, entidad_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- 3b. Pasarela, enlaces para clientes, aceptaciones y pago de comisiones
-- ---------------------------------------------------------------------

-- Cuenta Wompi de cada inmobiliaria. Los secretos van cifrados (sodium) y nunca salen del servidor.
CREATE TABLE pasarelas_pago (
  id                         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  organizacion_id            BIGINT UNSIGNED NOT NULL,
  proveedor                  ENUM('wompi') NOT NULL DEFAULT 'wompi',
  ambiente                   ENUM('pruebas','produccion') NOT NULL DEFAULT 'pruebas',
  llave_publica              VARCHAR(120) NOT NULL,
  secreto_integridad_cifrado VARBINARY(255) NOT NULL,
  secreto_eventos_cifrado    VARBINARY(255) NOT NULL,
  activa                     TINYINT(1) NOT NULL DEFAULT 1,
  creado_en                  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_pasarela_org (organizacion_id, proveedor),
  CONSTRAINT fk_pas_org FOREIGN KEY (organizacion_id) REFERENCES organizaciones(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Cada QR generado y lo que respondió Wompi por evento (no por la redirección del navegador).
CREATE TABLE transacciones_pasarela (
  id               BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  referencia       VARCHAR(60) NOT NULL,
  pasarela_id      BIGINT UNSIGNED NOT NULL,
  lote_id          BIGINT UNSIGNED NOT NULL,
  separacion_id    BIGINT UNSIGNED NULL,
  vendedor_id      BIGINT UNSIGNED NOT NULL,
  tipo             ENUM('minimo','total','abono') NOT NULL,
  monto_centavos   BIGINT UNSIGNED NOT NULL,
  estado           ENUM('creada','aprobada','rechazada','anulada','error') NOT NULL DEFAULT 'creada',
  proveedor_id     VARCHAR(80) NULL,              -- id de la transacción en Wompi
  evento           JSON NULL,                     -- último evento recibido, ya verificado
  creado_en        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado_en   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_tx_ref (referencia),
  KEY ix_tx_lote (lote_id),
  CONSTRAINT fk_tx_pas FOREIGN KEY (pasarela_id) REFERENCES pasarelas_pago(id),
  CONSTRAINT fk_tx_lote FOREIGN KEY (lote_id) REFERENCES lotes(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Enlace que el vendedor comparte: el cliente solo ve lo que aquí se define.
CREATE TABLE enlaces_compartidos (
  codigo         CHAR(22) PRIMARY KEY,            -- aleatorio, no adivinable
  vendedor_id    BIGINT UNSIGNED NOT NULL,
  proyecto_id    BIGINT UNSIGNED NOT NULL,
  lote_id        BIGINT UNSIGNED NULL,
  modo           ENUM('lote','plano','ruta') NOT NULL,
  ajuste_pct     DECIMAL(5,2) NOT NULL DEFAULT 0,  -- precio 3 = precio 2 × (1 + ajuste)
  visitas        INT UNSIGNED NOT NULL DEFAULT 0,
  vence_en       DATETIME NULL,
  revocado       TINYINT(1) NOT NULL DEFAULT 0,
  creado_en      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_enl_vend (vendedor_id),
  CONSTRAINT fk_enl_vend FOREIGN KEY (vendedor_id) REFERENCES organizacion_miembros(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Condiciones de separación aceptadas antes de pagar (prueba en caso de desistimiento).
CREATE TABLE aceptaciones (
  id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  cliente_id     BIGINT UNSIGNED NOT NULL,
  separacion_id  BIGINT UNSIGNED NULL,
  documento      VARCHAR(60) NOT NULL,            -- p. ej. 'condiciones_separacion'
  version_texto  VARCHAR(20) NOT NULL,
  hash_texto     CHAR(64) NOT NULL,               -- sha256 del texto mostrado
  aceptado_en    DATETIME NOT NULL,
  ip             VARCHAR(45) NULL,
  dispositivo_id CHAR(36) NULL,
  KEY ix_acep_cli (cliente_id),
  CONSTRAINT fk_acep_cli FOREIGN KEY (cliente_id) REFERENCES clientes(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE cuentas_cobro (
  id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  organizacion_id BIGINT UNSIGNED NOT NULL,       -- inmobiliaria que debe
  vendedor_id    BIGINT UNSIGNED NOT NULL,
  numero         INT UNSIGNED NOT NULL,
  total          DECIMAL(14,2) NOT NULL,
  pdf_url        VARCHAR(255) NULL,
  estado         ENUM('emitida','pagada','anulada') NOT NULL DEFAULT 'emitida',
  factura_dian   VARCHAR(60) NULL,                -- CUFE/CUDS cuando se integre la DIAN
  creado_en      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_cc_num (organizacion_id, numero)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Entrega de comisiones al vendedor, con evidencia.
CREATE TABLE pagos_comision (
  id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  organizacion_id BIGINT UNSIGNED NOT NULL,
  vendedor_id    BIGINT UNSIGNED NOT NULL,
  cuenta_cobro_id BIGINT UNSIGNED NULL,
  valor          DECIMAL(14,2) NOT NULL,
  metodo         ENUM('efectivo','transferencia','cheque') NOT NULL,
  firma_url      VARCHAR(255) NULL,               -- firma en pantalla de quien recibe
  foto_url       VARCHAR(255) NULL,               -- foto de la entrega
  pagado_por     BIGINT UNSIGNED NOT NULL,
  pagado_en      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_pc_vend (vendedor_id),
  CONSTRAINT fk_pc_cc FOREIGN KEY (cuenta_cobro_id) REFERENCES cuentas_cobro(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- 4. Sincronización y trazabilidad
-- ---------------------------------------------------------------------

-- Bitácora única: cada cambio de un proyecto. `seq` es el cursor de delta.
CREATE TABLE eventos (
  seq           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  proyecto_id   BIGINT UNSIGNED NOT NULL,
  entidad       VARCHAR(30) NOT NULL,           -- lote, separacion, venta, precio...
  entidad_id    BIGINT UNSIGNED NOT NULL,
  accion        VARCHAR(30) NOT NULL,           -- separar, liberar, vender, cambiar_precio...
  datos         JSON NOT NULL,                  -- estado nuevo (lo que el dispositivo aplica)
  visibilidad   ENUM('todos','promotor','inmobiliaria') NOT NULL DEFAULT 'todos',
  organizacion_id BIGINT UNSIGNED NULL,         -- para visibilidad = inmobiliaria
  usuario_id    BIGINT UNSIGNED NULL,
  dispositivo_id CHAR(36) NULL,
  creado_en     DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_evt_proyecto_seq (proyecto_id, seq)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE dispositivos (
  id              CHAR(36) PRIMARY KEY,         -- uuid generado en el navegador
  usuario_id      BIGINT UNSIGNED NOT NULL,
  nombre          VARCHAR(80) NULL,
  ultimo_seq      BIGINT UNSIGNED NOT NULL DEFAULT 0,
  ultimo_contacto DATETIME NULL,
  creado_en       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_disp_usuario (usuario_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Cada operación recibida de la cola offline, con su resultado.
CREATE TABLE operaciones_sync (
  uuid           CHAR(36) PRIMARY KEY,
  dispositivo_id CHAR(36) NOT NULL,
  usuario_id     BIGINT UNSIGNED NOT NULL,
  tipo           VARCHAR(30) NOT NULL,
  payload        JSON NOT NULL,
  resultado      ENUM('aplicada','rechazada','error') NOT NULL,
  detalle        VARCHAR(255) NULL,
  hecha_en_dispositivo DATETIME NULL,
  recibida_en    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE sesiones (
  token_hash    CHAR(64) PRIMARY KEY,           -- sha256 del token, nunca el token
  usuario_id    BIGINT UNSIGNED NOT NULL,
  dispositivo_id CHAR(36) NULL,
  expira_en     DATETIME NOT NULL,
  creado_en     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_ses_usuario (usuario_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- 5. Negocio de la plataforma (se define después)
-- ---------------------------------------------------------------------

CREATE TABLE planes (
  id            SMALLINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nombre        VARCHAR(60) NOT NULL,
  dirigido_a    ENUM('promotor','inmobiliaria','vendedor') NOT NULL,
  cobro         ENUM('mensual','por_proyecto','por_lote_vendido','gratis') NOT NULL,
  valor         DECIMAL(14,2) NOT NULL DEFAULT 0,
  limites       JSON NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE suscripciones (
  id               BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  plan_id          SMALLINT UNSIGNED NOT NULL,
  organizacion_id  BIGINT UNSIGNED NULL,
  usuario_id       BIGINT UNSIGNED NULL,
  proyecto_id      BIGINT UNSIGNED NULL,
  inicia           DATE NOT NULL,
  termina          DATE NULL,
  estado           ENUM('prueba','activa','vencida','cancelada') NOT NULL,
  CONSTRAINT fk_sus_plan FOREIGN KEY (plan_id) REFERENCES planes(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- Pre-separar un lote: la regla "gana quien llegue primero al servidor"
-- (lotes.estado: disponible → presep → verificando → separado; solo la inmobiliaria pasa a separado)
-- ---------------------------------------------------------------------
-- START TRANSACTION;
--   INSERT INTO separaciones (uuid, lote_id, ..., estado) VALUES (?, ?, ..., 'pre');
--   UPDATE lotes
--      SET estado = 'separado', separacion_id = LAST_INSERT_ID(), version = version + 1
--    WHERE id = ? AND estado = 'disponible';
--   -- filas afectadas = 0  ->  ROLLBACK y responder "ya separado por X a las HH:MM"
--   INSERT INTO eventos (proyecto_id, entidad, entidad_id, accion, datos) VALUES (...);
-- COMMIT;
--
-- Vencimientos (cron del hosting cada 5 minutos):
--   UPDATE separaciones SET estado = 'vencida' WHERE estado = 'activa' AND vence_en < NOW();
--   + liberar los lotes y avisar al primero de lista_espera.
