-- ============================================
-- CRIAÇÃO DAS TABELAS
-- ============================================

-- Tabela de Pacientes
CREATE TABLE pacientes (
    id SERIAL PRIMARY KEY,
    nome VARCHAR(100) NOT NULL,
    cpf VARCHAR(14) UNIQUE NOT NULL,
    data_nascimento DATE NOT NULL,
    telefone VARCHAR(15),
    email VARCHAR(100),
    endereco TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tabela de Médicos
CREATE TABLE medicos (
    id SERIAL PRIMARY KEY,
    nome VARCHAR(100) NOT NULL,
    crm VARCHAR(20) UNIQUE NOT NULL,
    especialidade VARCHAR(50) NOT NULL,
    telefone VARCHAR(15),
    email VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tabela de Consultas
CREATE TABLE consultas (
    id SERIAL PRIMARY KEY,
    paciente_id INTEGER NOT NULL REFERENCES pacientes(id) ON DELETE CASCADE,
    medico_id INTEGER NOT NULL REFERENCES medicos(id) ON DELETE CASCADE,
    data_hora TIMESTAMP NOT NULL,
    status VARCHAR(20) DEFAULT 'agendada' CHECK (status IN ('agendada', 'realizada', 'cancelada')),
    observacoes TEXT,
    motivo_cancelamento TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tabela de Histórico (para o Trigger)
CREATE TABLE historico_consultas (
    id SERIAL PRIMARY KEY,
    consulta_id INTEGER NOT NULL,
    paciente_id INTEGER NOT NULL,
    medico_id INTEGER NOT NULL,
    data_hora TIMESTAMP NOT NULL,
    status_anterior VARCHAR(20),
    status_novo VARCHAR(20),
    acao VARCHAR(50),
    usuario VARCHAR(50) DEFAULT CURRENT_USER,
    data_modificacao TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- FUNCTIONS (FUNÇÕES)
-- ============================================

-- Function 1: Verificar disponibilidade do médico
CREATE OR REPLACE FUNCTION verificar_disponibilidade(
    p_medico_id INTEGER,
    p_data_hora TIMESTAMP
) RETURNS BOOLEAN AS $$
DECLARE
    consultas_conflito INTEGER;
BEGIN
    -- Verifica se há consultas no mesmo horário (intervalo de 1 hora)
    SELECT COUNT(*) INTO consultas_conflito
    FROM consultas
    WHERE medico_id = p_medico_id
      AND status IN ('agendada', 'realizada')
      AND data_hora BETWEEN p_data_hora - INTERVAL '1 hour' 
                        AND p_data_hora + INTERVAL '1 hour';
    
    RETURN consultas_conflito = 0;
END;
$$ LANGUAGE plpgsql;

-- Function 2: Calcular idade do paciente
CREATE OR REPLACE FUNCTION calcular_idade(p_paciente_id INTEGER)
RETURNS INTEGER AS $$
DECLARE
    v_data_nascimento DATE;
    v_idade INTEGER;
BEGIN
    SELECT data_nascimento INTO v_data_nascimento
    FROM pacientes
    WHERE id = p_paciente_id;
    
    IF v_data_nascimento IS NULL THEN
        RETURN NULL;
    END IF;
    
    v_idade := EXTRACT(YEAR FROM AGE(CURRENT_DATE, v_data_nascimento));
    RETURN v_idade;
END;
$$ LANGUAGE plpgsql;

-- Function 3: Contar consultas do paciente
CREATE OR REPLACE FUNCTION contar_consultas_paciente(
    p_paciente_id INTEGER,
    p_status VARCHAR DEFAULT NULL
) RETURNS INTEGER AS $$
DECLARE
    total INTEGER;
BEGIN
    IF p_status IS NULL THEN
        SELECT COUNT(*) INTO total
        FROM consultas
        WHERE paciente_id = p_paciente_id;
    ELSE
        SELECT COUNT(*) INTO total
        FROM consultas
        WHERE paciente_id = p_paciente_id
          AND status = p_status;
    END IF;
    
    RETURN total;
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- PROCEDURES (PROCEDIMENTOS)
-- ============================================

-- Procedure 1: Agendar Consulta com Validações
CREATE OR REPLACE PROCEDURE agendar_consulta(
    p_paciente_id INTEGER,
    p_medico_id INTEGER,
    p_data_hora TIMESTAMP,
    p_observacoes TEXT DEFAULT NULL
) AS $$
DECLARE
    v_disponivel BOOLEAN;
BEGIN
    -- Validar se a data não está no passado
    IF p_data_hora < CURRENT_TIMESTAMP THEN
        RAISE EXCEPTION 'Não é possível agendar consultas no passado';
    END IF;
    
    -- Verificar disponibilidade do médico
    v_disponivel := verificar_disponibilidade(p_medico_id, p_data_hora);
    
    IF NOT v_disponivel THEN
        RAISE EXCEPTION 'Médico não disponível neste horário';
    END IF;
    
    -- Inserir a consulta
    INSERT INTO consultas (paciente_id, medico_id, data_hora, observacoes, status)
    VALUES (p_paciente_id, p_medico_id, p_data_hora, p_observacoes, 'agendada');
    
    RAISE NOTICE 'Consulta agendada com sucesso!';
END;
$$ LANGUAGE plpgsql;

-- Procedure 2: Cancelar Consulta
CREATE OR REPLACE PROCEDURE cancelar_consulta(
    p_consulta_id INTEGER,
    p_motivo TEXT
) AS $$
BEGIN
    -- Validar se a consulta existe e não está cancelada
    IF NOT EXISTS (
        SELECT 1 FROM consultas 
        WHERE id = p_consulta_id AND status != 'cancelada'
    ) THEN
        RAISE EXCEPTION 'Consulta não encontrada ou já cancelada';
    END IF;
    
    -- Atualizar status da consulta
    UPDATE consultas
    SET status = 'cancelada',
        motivo_cancelamento = p_motivo,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = p_consulta_id;
    
    RAISE NOTICE 'Consulta cancelada com sucesso!';
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- TRIGGERS (GATILHOS)
-- ============================================

-- Trigger Function: Registrar histórico de alterações
CREATE OR REPLACE FUNCTION registrar_historico_consulta()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO historico_consultas (
            consulta_id, paciente_id, medico_id, data_hora,
            status_anterior, status_novo, acao
        ) VALUES (
            NEW.id, NEW.paciente_id, NEW.medico_id, NEW.data_hora,
            NULL, NEW.status, 'INSERT'
        );
    ELSIF TG_OP = 'UPDATE' THEN
        INSERT INTO historico_consultas (
            consulta_id, paciente_id, medico_id, data_hora,
            status_anterior, status_novo, acao
        ) VALUES (
            NEW.id, NEW.paciente_id, NEW.medico_id, NEW.data_hora,
            OLD.status, NEW.status, 'UPDATE'
        );
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO historico_consultas (
            consulta_id, paciente_id, medico_id, data_hora,
            status_anterior, status_novo, acao
        ) VALUES (
            OLD.id, OLD.paciente_id, OLD.medico_id, OLD.data_hora,
            OLD.status, NULL, 'DELETE'
        );
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Criar Trigger
CREATE TRIGGER trigger_historico_consultas
AFTER INSERT OR UPDATE OR DELETE ON consultas
FOR EACH ROW
EXECUTE FUNCTION registrar_historico_consulta();

-- ============================================
-- DADOS DE EXEMPLO (PARA TESTE)
-- ============================================

-- Inserir Pacientes
INSERT INTO pacientes (nome, cpf, data_nascimento, telefone, email) VALUES
('Maria Silva Santos', '123.456.789-00', '1985-03-15', '(89) 99999-1111', 'maria@email.com'),
('João Pedro Oliveira', '234.567.890-11', '1990-07-22', '(89) 99999-2222', 'joao@email.com'),
('Ana Paula Costa', '345.678.901-22', '1978-11-30', '(89) 99999-3333', 'ana@email.com'),
('Carlos Eduardo Lima', '456.789.012-33', '2000-01-10', '(89) 99999-4444', 'carlos@email.com');

-- Inserir Médicos
INSERT INTO medicos (nome, crm, especialidade, telefone, email) VALUES
('Dr. Roberto Almeida', 'CRM-PI 12345', 'Cardiologia', '(89) 98888-1111', 'roberto@clinica.com'),
('Dra. Fernanda Souza', 'CRM-PI 23456', 'Pediatria', '(89) 98888-2222', 'fernanda@clinica.com'),
('Dr. Marcos Vieira', 'CRM-PI 34567', 'Ortopedia', '(89) 98888-3333', 'marcos@clinica.com'),
('Dra. Juliana Martins', 'CRM-PI 45678', 'Dermatologia', '(89) 98888-4444', 'juliana@clinica.com');

-- Agendar algumas consultas usando a procedure
CALL agendar_consulta(1, 1, '2026-01-30 10:00:00', 'Consulta de rotina');
CALL agendar_consulta(2, 2, '2026-01-30 14:00:00', 'Acompanhamento infantil');
CALL agendar_consulta(3, 3, '2026-01-31 09:00:00', 'Dor no joelho');

-- ============================================
-- CONSULTAS ÚTEIS PARA TESTES
-- ============================================

-- Ver todas as consultas com informações completas
SELECT 
    c.id,
    p.nome AS paciente,
    m.nome AS medico,
    m.especialidade,
    c.data_hora,
    c.status,
    c.observacoes
FROM consultas c
JOIN pacientes p ON c.paciente_id = p.id
JOIN medicos m ON c.medico_id = m.id
ORDER BY c.data_hora;

-- Ver histórico de alterações
SELECT 
    h.*,
    p.nome AS paciente,
    m.nome AS medico
FROM historico_consultas h
JOIN pacientes p ON h.paciente_id = p.id
JOIN medicos m ON h.medico_id = m.id
ORDER BY h.data_modificacao DESC;

-- Testar funções
SELECT calcular_idade(1) AS idade_paciente;
SELECT contar_consultas_paciente(1) AS total_consultas;
SELECT verificar_disponibilidade(1, '2026-01-30 11:00:00') AS disponivel;