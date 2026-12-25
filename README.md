![Lights Out Below](assets/logo.png)

A short first-person horror game that runs in your browser.

**[Play it here](https://kiddeke.github.io/lights-out-below/)**

You're at the bottom of an abandoned mine and the lift is dead. Light the six lost lanterns to wake it, then get back and ride it out. The Foreman is down there too. He never clocked out.

![The Foreman, standing in a dark tunnel](assets/screenshot.png)

## How to survive

- **Follow the tapping.** It comes from the nearest unlit lantern.
- **Don't look at him.** Your vision fills with static, and if it fills up completely, that's it.
- **Every lantern makes him faster.** Lighting one also scares him off for a few seconds and recharges your headlamp.
- **Save your sprint.** You'll want it once the lift wakes up.

The mine is different every time.

| Control | Action |
| --- | --- |
| `W` `A` `S` `D` or arrow keys | Move |
| Mouse | Look |
| `Shift` | Run |
| `Esc` or `P` | Pause |

On a phone, use your left thumb to move (push further to run) and your right thumb to look.

**Warning:** contains jump scares, loud sounds and flickering light. The title screen has options for volume, sound captions, and less flashing and shaking.

## Run it yourself

Download the repository and open `index.html`. No server or install is needed.

To change the code, edit the files in `src/`, then:

```
npm install
npm run build
npm test
```

`npm run logo` redraws the SVG logo and icon.

Built with [three.js](https://threejs.org). All the textures, models and sounds are generated in code. MIT licensed.
