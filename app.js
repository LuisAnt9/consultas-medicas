// ============================================
// APP.JS - APLICAÇÃO PRINCIPAL
// Sistema de Gerenciamento de Consultas Médicas
// ============================================

const express = require('express');
const { Pool } = require('pg');
const path = require('path');

const app = express();
const port = 3000;

// Configuração do PostgreSQL
const pool = new Pool({
    user: 'postgres',
    host: 'localhost',
    database: 'consultas_medicas',
    password: 'Deus123',
    port: 5433,
});

// Middlewares
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));

// Configurar view engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// ============================================
// ROTAS - PÁGINA INICIAL
// ============================================

app.get('/', (req, res) => {
    res.render('index');
});

// ============================================
// ROTAS - PACIENTES (CRUD)
// ============================================

// Listar todos os pacientes
app.get('/pacientes', async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT 
                id, 
                nome, 
                cpf, 
                data_nascimento, 
                telefone, 
                email,
                calcular_idade(id) as idade
            FROM pacientes 
            ORDER BY nome
        `);
        res.render('pacientes/lista', { pacientes: result.rows });
    } catch (err) {
        console.error(err);
        res.status(500).send('Erro ao buscar pacientes');
    }
});

// Formulário novo paciente
app.get('/pacientes/novo', (req, res) => {
    res.render('pacientes/form', { paciente: null, erro: null });
});

// Criar paciente
app.post('/pacientes', async (req, res) => {
    const { nome, cpf, data_nascimento, telefone, email, endereco } = req.body;
    try {
        await pool.query(`
            INSERT INTO pacientes (nome, cpf, data_nascimento, telefone, email, endereco)
            VALUES ($1, $2, $3, $4, $5, $6)
        `, [nome, cpf, data_nascimento, telefone, email, endereco]);
        res.redirect('/pacientes');
    } catch (err) {
        console.error(err);
        res.render('pacientes/form', {
            paciente: req.body,
            erro: 'Erro ao cadastrar paciente. CPF pode já estar cadastrado.'
        });
    }
});

// Editar paciente
app.get('/pacientes/editar/:id', async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM pacientes WHERE id = $1', [req.params.id]);
        if (result.rows.length === 0) {
            return res.status(404).send('Paciente não encontrado');
        }
        res.render('pacientes/form', { paciente: result.rows[0], erro: null });
    } catch (err) {
        console.error(err);
        res.status(500).send('Erro ao buscar paciente');
    }
});

// Atualizar paciente
app.post('/pacientes/atualizar/:id', async (req, res) => {
    const { nome, cpf, data_nascimento, telefone, email, endereco } = req.body;
    try {
        await pool.query(`
            UPDATE pacientes 
            SET nome = $1, cpf = $2, data_nascimento = $3, 
                telefone = $4, email = $5, endereco = $6
            WHERE id = $7
        `, [nome, cpf, data_nascimento, telefone, email, endereco, req.params.id]);
        res.redirect('/pacientes');
    } catch (err) {
        console.error(err);
        res.status(500).send('Erro ao atualizar paciente');
    }
});

// Deletar paciente
app.post('/pacientes/deletar/:id', async (req, res) => {
    try {
        await pool.query('DELETE FROM pacientes WHERE id = $1', [req.params.id]);
        res.redirect('/pacientes');
    } catch (err) {
        console.error(err);
        res.status(500).send('Erro ao deletar paciente');
    }
});

// ============================================
// ROTAS - MÉDICOS (CRUD)
// ============================================

// Listar todos os médicos
app.get('/medicos', async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM medicos ORDER BY nome');
        res.render('medicos/lista', { medicos: result.rows });
    } catch (err) {
        console.error(err);
        res.status(500).send('Erro ao buscar médicos');
    }
});

// Formulário novo médico
app.get('/medicos/novo', (req, res) => {
    res.render('medicos/form', { medico: null, erro: null });
});

// Criar médico
app.post('/medicos', async (req, res) => {
    const { nome, crm, especialidade, telefone, email } = req.body;
    try {
        await pool.query(`
            INSERT INTO medicos (nome, crm, especialidade, telefone, email)
            VALUES ($1, $2, $3, $4, $5)
        `, [nome, crm, especialidade, telefone, email]);
        res.redirect('/medicos');
    } catch (err) {
        console.error(err);
        res.render('medicos/form', {
            medico: req.body,
            erro: 'Erro ao cadastrar médico. CRM pode já estar cadastrado.'
        });
    }
});

// Editar médico
app.get('/medicos/editar/:id', async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM medicos WHERE id = $1', [req.params.id]);
        if (result.rows.length === 0) {
            return res.status(404).send('Médico não encontrado');
        }
        res.render('medicos/form', { medico: result.rows[0], erro: null });
    } catch (err) {
        console.error(err);
        res.status(500).send('Erro ao buscar médico');
    }
});

// Atualizar médico
app.post('/medicos/atualizar/:id', async (req, res) => {
    const { nome, crm, especialidade, telefone, email } = req.body;
    try {
        await pool.query(`
            UPDATE medicos 
            SET nome = $1, crm = $2, especialidade = $3, telefone = $4, email = $5
            WHERE id = $6
        `, [nome, crm, especialidade, telefone, email, req.params.id]);
        res.redirect('/medicos');
    } catch (err) {
        console.error(err);
        res.status(500).send('Erro ao atualizar médico');
    }
});

// Deletar médico
app.post('/medicos/deletar/:id', async (req, res) => {
    try {
        await pool.query('DELETE FROM medicos WHERE id = $1', [req.params.id]);
        res.redirect('/medicos');
    } catch (err) {
        console.error(err);
        res.status(500).send('Erro ao deletar médico');
    }
});

// ============================================
// ROTAS - CONSULTAS (USANDO PROCEDURES)
// ============================================

// Listar todas as consultas
app.get('/consultas', async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT 
                c.id,
                p.nome AS paciente_nome,
                m.nome AS medico_nome,
                m.especialidade,
                c.data_hora,
                c.status,
                c.observacoes,
                c.motivo_cancelamento
            FROM consultas c
            JOIN pacientes p ON c.paciente_id = p.id
            JOIN medicos m ON c.medico_id = m.id
            ORDER BY c.data_hora DESC
        `);
        res.render('consultas/lista', { consultas: result.rows });
    } catch (err) {
        console.error(err);
        res.status(500).send('Erro ao buscar consultas');
    }
});

// Formulário nova consulta
app.get('/consultas/novo', async (req, res) => {
    try {
        const pacientes = await pool.query('SELECT id, nome FROM pacientes ORDER BY nome');
        const medicos = await pool.query('SELECT id, nome, especialidade FROM medicos ORDER BY nome');
        res.render('consultas/form', {
            pacientes: pacientes.rows,
            medicos: medicos.rows,
            erro: null
        });
    } catch (err) {
        console.error(err);
        res.status(500).send('Erro ao carregar formulário');
    }
});

// Agendar consulta (USANDO PROCEDURE)
app.post('/consultas', async (req, res) => {
    const { paciente_id, medico_id, data_hora, observacoes } = req.body;
    try {
        await pool.query(
            'CALL agendar_consulta($1, $2, $3, $4)',
            [paciente_id, medico_id, data_hora, observacoes]
        );
        res.redirect('/consultas');
    } catch (err) {
        console.error(err);
        const pacientes = await pool.query('SELECT id, nome FROM pacientes ORDER BY nome');
        const medicos = await pool.query('SELECT id, nome, especialidade FROM medicos ORDER BY nome');
        res.render('consultas/form', {
            pacientes: pacientes.rows,
            medicos: medicos.rows,
            erro: err.message
        });
    }
});

// Cancelar consulta (USANDO PROCEDURE)
app.post('/consultas/cancelar/:id', async (req, res) => {
    const { motivo } = req.body;
    try {
        await pool.query('CALL cancelar_consulta($1, $2)', [req.params.id, motivo]);
        res.redirect('/consultas');
    } catch (err) {
        console.error(err);
        res.status(500).send('Erro ao cancelar consulta: ' + err.message);
    }
});

// Atualizar status da consulta
app.post('/consultas/status/:id', async (req, res) => {
    const { status } = req.body;
    try {
        await pool.query(
            'UPDATE consultas SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
            [status, req.params.id]
        );
        res.redirect('/consultas');
    } catch (err) {
        console.error(err);
        res.status(500).send('Erro ao atualizar status');
    }
});

// ============================================
// ROTAS - RELATÓRIOS E FUNÇÕES
// ============================================

// Relatório de consultas por paciente
app.get('/relatorios/paciente/:id', async (req, res) => {
    try {
        const paciente = await pool.query('SELECT * FROM pacientes WHERE id = $1', [req.params.id]);

        // Usar a função para contar consultas
        const total = await pool.query('SELECT contar_consultas_paciente($1) as total', [req.params.id]);
        const agendadas = await pool.query("SELECT contar_consultas_paciente($1, 'agendada') as total", [req.params.id]);
        const realizadas = await pool.query("SELECT contar_consultas_paciente($1, 'realizada') as total", [req.params.id]);
        const canceladas = await pool.query("SELECT contar_consultas_paciente($1, 'cancelada') as total", [req.params.id]);

        const consultas = await pool.query(`
            SELECT c.*, m.nome as medico_nome, m.especialidade
            FROM consultas c
            JOIN medicos m ON c.medico_id = m.id
            WHERE c.paciente_id = $1
            ORDER BY c.data_hora DESC
        `, [req.params.id]);

        res.render('relatorios/paciente', {
            paciente: paciente.rows[0],
            total: total.rows[0].total,
            agendadas: agendadas.rows[0].total,
            realizadas: realizadas.rows[0].total,
            canceladas: canceladas.rows[0].total,
            consultas: consultas.rows
        });
    } catch (err) {
        console.error(err);
        res.status(500).send('Erro ao gerar relatório');
    }
});

// Ver histórico de alterações (TRIGGER)
app.get('/historico', async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT 
                h.*,
                p.nome AS paciente_nome,
                m.nome AS medico_nome
            FROM historico_consultas h
            JOIN pacientes p ON h.paciente_id = p.id
            JOIN medicos m ON h.medico_id = m.id
            ORDER BY h.data_modificacao DESC
            LIMIT 50
        `);
        res.render('historico', { historico: result.rows });
    } catch (err) {
        console.error(err);
        res.status(500).send('Erro ao buscar histórico');
    }
});

// ============================================
// INICIAR SERVIDOR
// ============================================

app.listen(port, () => {
    console.log(`Servidor rodando em http://localhost:${port}`);
    console.log('Sistema de Gerenciamento de Consultas Médicas');
});

// Tratamento de erros não capturados
process.on('unhandledRejection', (err) => {
    console.error('Erro não tratado:', err);
});