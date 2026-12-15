ALTER TABLE usuarios ADD COLUMN cliente_id integer REFERENCES clientes(id);
