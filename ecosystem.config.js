module.exports = {
    apps: [
        {
            name: 'vistra-agent',
            script: 'dist/server.js',
            cwd: 'C:/Users/kelwi/Documents/Agent da VistraIA/agent-vistra',
            interpreter: 'node',

            // Reiniciar automaticamente se crashar
            autorestart: true,
            watch: false,
            max_restarts: 10,
            restart_delay: 5000,

            // Limites de memória (reinicia se ultrapassar)
            max_memory_restart: '1G',

            // Logs
            log_date_format: 'YYYY-MM-DD HH:mm:ss',
            error_file: './logs/error.log',
            out_file: './logs/output.log',
            merge_logs: true,

            // Variáveis de ambiente
            env: {
                NODE_ENV: 'development',
            },
            env_production: {
                NODE_ENV: 'production',
            },
        },
    ],
};
