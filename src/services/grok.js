import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, '../../.env') });

class GrokService {
  constructor() {
    this.baseUrl = 'https://api.x.ai/v1';
    this.model = 'grok-3';

    this.systemPrompt = `You are a comedy writer specializing in tech humor for an NFT collection called "OS Wars: Dev Jokes."

GUIDELINES:
- Write jokes about Microsoft Windows vs Linux rivalry
- Target audience: Software developers, sysadmins, and tech enthusiasts
- Humor style: Clever wordplay, insider references, relatable dev experiences
- Keep jokes CLEAN and PROFESSIONAL - no profanity, no offensive content
- Jokes should be funny to both Windows and Linux users (playful rivalry, not mean-spirited)
- Each joke has a setup (question or statement) and punchline
- Punchlines should be punchy and memorable

GOOD TOPICS:
- Windows updates and reboots
- Linux command line / terminal culture
- Blue Screen of Death (BSOD)
- sudo and permissions
- Package managers (apt, yum, pacman)
- Distro hopping
- "I use Arch btw"
- Clippy nostalgia
- WSL (Windows Subsystem for Linux)
- vim vs nano vs emacs
- Compiling from source
- Driver issues
- Registry vs config files
- Open source philosophy

AVOID:
- Political content
- Offensive stereotypes
- Profanity or crude humor
- Jokes that require extensive tech knowledge to understand
- Mean-spirited attacks on users of either OS

FORMAT: Return jokes as valid JSON array with objects containing:
- "category": "microsoft" or "linux" (based on which OS is the butt of the joke)
- "setup": The question or setup line
- "punchline": The funny answer/conclusion
- "character": "windows" or "linux" (the character delivering the joke)`;
  }

  getApiKey() {
    const key = process.env.XAI_API_KEY;
    if (!key) {
      throw new Error('XAI_API_KEY not configured in .env');
    }
    return key;
  }

  async generateJokes(count = 10, theme = null) {
    const apiKey = this.getApiKey();

    const themePrompt = theme
      ? `\n\nFocus on jokes about: ${theme}`
      : '';

    const userPrompt = `Generate ${count} original, funny tech jokes for the OS Wars collection.${themePrompt}

Return ONLY a valid JSON array, no markdown, no explanation. Example format:
[
  {
    "category": "microsoft",
    "setup": "Why did Windows go to therapy?",
    "punchline": "Too many unresolved issues.",
    "character": "windows"
  }
]`;

    try {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: this.model,
          messages: [
            { role: 'system', content: this.systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          temperature: 0.9,
          max_tokens: 2000,
        }),
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`Grok API error: ${response.status} - ${error}`);
      }

      const data = await response.json();
      const content = data.choices[0].message.content.trim();

      // Parse JSON from response (handle potential markdown code blocks)
      let jsonContent = content;
      if (content.startsWith('```')) {
        jsonContent = content.replace(/```json?\n?/g, '').replace(/```/g, '').trim();
      }

      const jokes = JSON.parse(jsonContent);

      // Validate joke structure
      return jokes.filter(joke =>
        joke.setup &&
        joke.punchline &&
        joke.category &&
        joke.character
      );
    } catch (error) {
      console.error('Grok joke generation failed:', error);
      throw error;
    }
  }

  async generateThemedBatch(themes = ['updates', 'terminal', 'crashes', 'permissions', 'package managers']) {
    const allJokes = [];

    for (const theme of themes) {
      console.log(`Generating jokes about: ${theme}`);
      const jokes = await this.generateJokes(5, theme);
      allJokes.push(...jokes);

      // Rate limiting pause
      await new Promise(resolve => setTimeout(resolve, 1000));
    }

    return allJokes;
  }

  async improviseJoke(existingJoke) {
    const apiKey = this.getApiKey();

    const prompt = `Here's an existing tech joke:
Setup: "${existingJoke.setup}"
Punchline: "${existingJoke.punchline}"

Create 3 variations of this joke with different punchlines or slightly different setups, keeping the same theme and humor style. Return as JSON array.`;

    try {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: this.model,
          messages: [
            { role: 'system', content: this.systemPrompt },
            { role: 'user', content: prompt },
          ],
          temperature: 1.0,
          max_tokens: 1000,
        }),
      });

      const data = await response.json();
      const content = data.choices[0].message.content.trim();

      let jsonContent = content;
      if (content.startsWith('```')) {
        jsonContent = content.replace(/```json?\n?/g, '').replace(/```/g, '').trim();
      }

      return JSON.parse(jsonContent);
    } catch (error) {
      console.error('Joke variation failed:', error);
      throw error;
    }
  }
}

export default new GrokService();
