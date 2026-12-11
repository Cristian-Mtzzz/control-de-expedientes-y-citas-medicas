--------------------------------------------------------------------------------
-- Consultorio multimédico · Esquema para MySQL / TiDB Cloud
--
-- Cómo ejecutarlo:
--   · Terminal:  npm run db:init   (crea las tablas y carga datos de ejemplo)
--   · Cliente MySQL: ejecutar este archivo completo contra la base `med3`.
--
-- ¡Atención! Borra las cinco tablas del sistema y las vuelve a crear vacías.
--
-- A diferencia de la versión de Oracle (db/oracle/schema.oracle.sql), aquí los
-- id se generan con AUTO_INCREMENT: no hacen falta secuencias ni disparadores.
--
-- Cuidado con los CHECK: TiDB los acepta al crear la tabla pero NO los aplica
-- mientras tidb_enable_check_constraint esté en 0, que es como viene por
-- defecto (comprobado en TiDB v8.5.3 serverless: un INSERT con estado
-- 'INVALIDO' pasó sin error). Por eso las columnas con lista cerrada de valores
-- (rol, sexo, tipo, estado) son ENUM, que TiDB sí rechaza. Los dos CHECK que
-- quedan (formato de hora y rango de duración) no tienen equivalente en ENUM:
-- quien los garantiza es la validación del servidor en src/routes/citas.js.
--------------------------------------------------------------------------------

-- Se desactivan las llaves foráneas para poder borrar en cualquier orden.
SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS notas;
DROP TABLE IF EXISTS seguimientos;
DROP TABLE IF EXISTS citas;
DROP TABLE IF EXISTS pacientes;
DROP TABLE IF EXISTS usuarios;
SET FOREIGN_KEY_CHECKS = 1;

-- Personal del consultorio: médicos y administración
CREATE TABLE usuarios (
  id             INT          NOT NULL AUTO_INCREMENT,
  nombre         VARCHAR(120) NOT NULL,
  email          VARCHAR(160) NOT NULL,
  password_hash  VARCHAR(100) NOT NULL,
  rol            ENUM('admin','medico') NOT NULL,
  especialidad   VARCHAR(80)      NULL,
  color          VARCHAR(7)   NOT NULL DEFAULT '#2d6fa8',
  logo_data      MEDIUMTEXT       NULL,
  activo         TINYINT(1)   NOT NULL DEFAULT 1,
  creado         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY usuarios_email_uk (email),
  CONSTRAINT usuarios_activo_ck CHECK (activo IN (0,1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE pacientes (
  id                   INT          NOT NULL AUTO_INCREMENT,
  nombres              VARCHAR(80)  NOT NULL,
  apellidos            VARCHAR(80)  NOT NULL,
  dni                  VARCHAR(20)      NULL,
  fecha_nac            DATE         NOT NULL,
  sexo                 ENUM('F','M') NOT NULL,
  telefono             VARCHAR(20)  NOT NULL,
  email                VARCHAR(160)     NULL,
  direccion            VARCHAR(200)     NULL,
  sangre               VARCHAR(3)       NULL,
  alergias             VARCHAR(200)     NULL,
  contacto_emergencia  VARCHAR(160)     NULL,
  medico_id            INT          NOT NULL,
  creado               TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY pacientes_dni_uk (dni),
  KEY pacientes_medico_ix (medico_id),
  CONSTRAINT pacientes_medico_fk FOREIGN KEY (medico_id) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- La hora se guarda como texto 'HH:MM'.
-- hora_min es una columna generada virtual (no ocupa espacio en disco): la misma
-- hora en minutos desde medianoche, para comparar cruces de horario con una resta.
CREATE TABLE citas (
  id                     INT          NOT NULL AUTO_INCREMENT,
  paciente_id            INT          NOT NULL,
  medico_id              INT          NOT NULL,
  fecha                  DATE         NOT NULL,
  hora                   CHAR(5)      NOT NULL,
  hora_min               SMALLINT GENERATED ALWAYS AS
                           (CAST(SUBSTRING(hora,1,2) AS UNSIGNED) * 60
                          + CAST(SUBSTRING(hora,4,2) AS UNSIGNED)) VIRTUAL,
  duracion               SMALLINT     NOT NULL DEFAULT 30,
  tipo                   ENUM('primera','subsiguiente') NOT NULL,
  motivo                 VARCHAR(200) NOT NULL,
  estado                 ENUM('programada','confirmada','atendida','cancelada','no_asistio')
                           NOT NULL DEFAULT 'programada',
  origen_seguimiento_id  INT              NULL,
  creado_por             INT              NULL,
  creado_por_nombre      VARCHAR(120)     NULL,
  creado                 TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY citas_medico_fecha_ix (medico_id, fecha),
  KEY citas_paciente_ix     (paciente_id),
  KEY citas_origen_seg_ix   (origen_seguimiento_id),
  KEY citas_creador_ix      (creado_por),
  CONSTRAINT citas_hora_ck     CHECK (hora REGEXP '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  CONSTRAINT citas_duracion_ck CHECK (duracion BETWEEN 5 AND 240),
  CONSTRAINT citas_paciente_fk FOREIGN KEY (paciente_id) REFERENCES pacientes (id),
  CONSTRAINT citas_medico_fk   FOREIGN KEY (medico_id)   REFERENCES usuarios (id),
  CONSTRAINT citas_creador_fk  FOREIGN KEY (creado_por)  REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Un control indicado al atender una cita.
-- Ciclo: pendiente -> agendado -> cumplido (o cerrado, si se cierra sin cita)
CREATE TABLE seguimientos (
  id              INT          NOT NULL AUTO_INCREMENT,
  paciente_id     INT          NOT NULL,
  medico_id       INT          NOT NULL,
  cita_origen_id  INT              NULL,
  fecha_objetivo  DATE         NOT NULL,
  motivo          VARCHAR(200) NOT NULL,
  estado          ENUM('pendiente','agendado','cumplido','cerrado')
                    NOT NULL DEFAULT 'pendiente',
  cita_id         INT              NULL,
  creado          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY seguimientos_medico_estado_ix (medico_id, estado),
  KEY seguimientos_paciente_ix      (paciente_id),
  KEY seguimientos_origen_ix        (cita_origen_id),
  KEY seguimientos_cita_ix          (cita_id),
  CONSTRAINT seguimientos_paciente_fk FOREIGN KEY (paciente_id)    REFERENCES pacientes (id),
  CONSTRAINT seguimientos_medico_fk   FOREIGN KEY (medico_id)      REFERENCES usuarios (id),
  CONSTRAINT seguimientos_origen_fk   FOREIGN KEY (cita_origen_id) REFERENCES citas (id),
  CONSTRAINT seguimientos_cita_fk     FOREIGN KEY (cita_id)        REFERENCES citas (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Se agrega al final porque citas y seguimientos se apuntan mutuamente
ALTER TABLE citas ADD CONSTRAINT citas_origen_seguimiento_fk
  FOREIGN KEY (origen_seguimiento_id) REFERENCES seguimientos (id);

-- Nota clínica: una por cita atendida
CREATE TABLE notas (
  id            INT          NOT NULL AUTO_INCREMENT,
  cita_id       INT          NOT NULL,
  paciente_id   INT          NOT NULL,
  medico_id     INT          NOT NULL,
  fecha         DATE         NOT NULL,
  motivo        VARCHAR(200)     NULL,
  examen        TEXT             NULL,
  diagnostico   VARCHAR(250) NOT NULL,
  tratamiento   TEXT             NULL,
  indicaciones  TEXT             NULL,
  creado        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY notas_cita_uk (cita_id),
  KEY notas_paciente_ix (paciente_id),
  KEY notas_medico_ix   (medico_id),
  CONSTRAINT notas_cita_fk     FOREIGN KEY (cita_id)     REFERENCES citas (id),
  CONSTRAINT notas_paciente_fk FOREIGN KEY (paciente_id) REFERENCES pacientes (id),
  CONSTRAINT notas_medico_fk   FOREIGN KEY (medico_id)   REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
