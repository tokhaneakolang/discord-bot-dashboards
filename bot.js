const { Client, GatewayIntentBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionsBitField, REST, Routes } = require('discord.js');
const express = require('express');
const session = require('express-session');

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('.'));

app.use(session({
    secret: 'admin-panel-secret-key-2024',
    resave: false,
    saveUninitialized: false,
    cookie: { secure: false, maxAge: 24 * 60 * 60 * 1000 }
}));

const TOKEN = process.env.BOT_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const PORT = process.env.PORT || 3000;

const ADMIN_USERNAME = 'khane';
const ADMIN_PASSWORD = 'khanelang';

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMessages
    ]
});

const embedConfigs = new Map();

client.once('ready', async () => {
    console.log(`✅ Bot ONLINE as ${client.user.tag}`);
    console.log(`📊 Serving ${client.guilds.cache.size} servers`);
    
    const commands = [
        {
            name: 'setup',
            description: 'Setup custom embed (Admin only)',
            options: [
                { name: 'title', type: 3, description: 'Embed title', required: true },
                { name: 'description', type: 3, description: 'Embed description', required: true },
                { name: 'button_text', type: 3, description: 'Button label', required: true },
                { name: 'button_url', type: 3, description: 'Button link', required: true },
                { name: 'color', type: 3, description: 'Hex color (#5865f2)', required: false }
            ]
        },
        { name: 'embed', description: 'Show the custom embed' },
        { name: 'verify', description: 'Verify yourself', options: [{ name: 'role', type: 3, description: 'Role ID', required: false }] },
        { name: 'admin', description: 'View all members (Admin only)' },
        { name: 'ping', description: 'Check bot latency' },
        { name: 'status', description: 'Bot status' },
        { name: 'dashboard', description: 'Get dashboard link' }
    ];

    try {
        const rest = new REST({ version: '10' }).setToken(TOKEN);
        await rest.put(Routes.applicationCommands(client.user.id), { body: commands });
        console.log('✅ Commands registered!');
    } catch (error) {
        console.error('❌ Command registration failed:', error);
    }
});

client.on('interactionCreate', async (interaction) => {
    if (!interaction.isChatInputCommand()) return;

    if (interaction.commandName === 'ping') {
        await interaction.reply({ content: `🏓 Pong! ${Date.now() - interaction.createdTimestamp}ms`, ephemeral: true });
        return;
    }

    if (interaction.commandName === 'status') {
        const embed = new EmbedBuilder()
            .setTitle('🤖 Bot Status')
            .setDescription(`✅ Online!\n📊 Servers: ${client.guilds.cache.size}\n💻 Ping: ${Math.round(client.ws.ping)}ms`)
            .setColor('#23a55a');
        await interaction.reply({ embeds: [embed], ephemeral: true });
        return;
    }

    if (interaction.commandName === 'dashboard') {
        await interaction.reply({ 
            content: `🌐 **Admin Dashboard:**\nhttps://${process.env.REPL_SLUG}.${process.env.REPL_OWNER}.repl.co\n\nLogin: \`khane\` / \`khanelang\``, 
            ephemeral: true 
        });
        return;
    }

    if (interaction.commandName === 'setup') {
        if (!interaction.member.permissions.has(PermissionsBitField.Flags.Administrator)) {
            await interaction.reply({ content: '❌ Admin only!', ephemeral: true });
            return;
        }

        const title = interaction.options.getString('title');
        const description = interaction.options.getString('description');
        const buttonText = interaction.options.getString('button_text');
        let buttonUrl = interaction.options.getString('button_url');
        const color = interaction.options.getString('color') || '#5865f2';

        if (!buttonUrl.startsWith('http')) buttonUrl = 'https://' + buttonUrl;

        embedConfigs.set(interaction.guildId, { title, description, buttonText, buttonUrl, color });
        await interaction.reply({ content: '✅ Embed configured! Use `/embed` to show it.', ephemeral: true });
        return;
    }

    if (interaction.commandName === 'embed') {
        const config = embedConfigs.get(interaction.guildId);
        if (!config) {
            await interaction.reply({ content: '❌ No embed configured. Run `/setup` first.', ephemeral: true });
            return;
        }

        const embed = new EmbedBuilder()
            .setTitle(config.title)
            .setDescription(config.description)
            .setColor(config.color);

        const button = new ActionRowBuilder()
            .addComponents(new ButtonBuilder().setLabel(config.buttonText).setStyle(ButtonStyle.Link).setURL(config.buttonUrl));

        await interaction.reply({ embeds: [embed], components: [button] });
        return;
    }

    if (interaction.commandName === 'verify') {
        const roleId = interaction.options.getString('role');
        if (roleId) {
            const role = interaction.guild.roles.cache.get(roleId);
            if (role) {
                await interaction.member.roles.add(role);
                await interaction.reply({ content: `✅ Verified! Got ${role.name} role.`, ephemeral: true });
            } else {
                await interaction.reply({ content: '❌ Role not found.', ephemeral: true });
            }
        } else {
            await interaction.reply({ content: '✅ Verified!', ephemeral: true });
        }
        return;
    }

    if (interaction.commandName === 'admin') {
        if (!interaction.member.permissions.has(PermissionsBitField.Flags.Administrator)) {
            await interaction.reply({ content: '❌ Admin only!', ephemeral: true });
            return;
        }

        await interaction.deferReply({ ephemeral: true });
        const members = await interaction.guild.members.fetch();
        const memberList = members.map(m => m.user.tag).slice(0, 30).join('\n');
        
        const embed = new EmbedBuilder()
            .setTitle(`👥 Members in ${interaction.guild.name}`)
            .setDescription(`**Total:** ${members.size}\n\n${memberList}`)
            .setColor('#5865f2');

        await interaction.editReply({ embeds: [embed] });
        return;
    }
});

app.get('/api/check-auth', (req, res) => {
    res.json({ isAdmin: req.session.isAdmin || false });
});

app.post('/api/login', (req, res) => {
    const { username, password } = req.body;
    if (username === ADMIN_USERNAME && password === ADMIN_PASSWORD) {
        req.session.isAdmin = true;
        res.json({ success: true });
    } else {
        res.status(401).json({ error: 'Invalid credentials' });
    }
});

app.post('/api/logout', (req, res) => {
    req.session.destroy();
    res.json({ success: true });
});

app.get('/api/stats', (req, res) => {
    if (!req.session.isAdmin) return res.status(401).json({ error: 'Unauthorized' });
    const servers = client.guilds.cache.map(g => ({
        id: g.id,
        name: g.name,
        memberCount: g.memberCount
    }));
    res.json({ servers, totalMembers: servers.reduce((a,b) => a + b.memberCount, 0), totalServers: servers.length });
});

app.get('/api/embeds', (req, res) => {
    if (!req.session.isAdmin) return res.status(401).json({ error: 'Unauthorized' });
    const embeds = Array.from(embedConfigs.entries()).map(([serverId, config]) => ({ serverId, ...config }));
    res.json(embeds);
});

app.get('/', (req, res) => {
    res.sendFile(__dirname + '/dashboard.html');
});

app.listen(PORT, () => {
    console.log(`🌐 Dashboard: https://${process.env.REPL_SLUG}.${process.env.REPL_OWNER}.repl.co`);
});

client.login(TOKEN);