import { importVendor } from '../lib/vendor.js';
import { parseJson } from '../lib/json.js';
import { segmented, textTool } from '../ui.js';

let library = null;
const getYaml = () => (library ??= importVendor('js-yaml.mjs'));

const YAML_SAMPLE = 'name: Grace Hopper\nborn: 1906\nlanguages:\n  - COBOL\n  - FLOW-MATIC\nknown_for: compilers\n';
const JSON_SAMPLE = '{\n  "name": "Grace Hopper",\n  "born": 1906,\n  "languages": ["COBOL", "FLOW-MATIC"],\n  "known_for": "compilers"\n}';

export default {
  mount(root, ctx) {
    const settings = { direction: 'to-json' };
    const toYaml = () => settings.direction === 'to-yaml';
    let tool;
    tool = textTool({
      placeholder: 'Paste YAML here', outputLabel: 'JSON', monoInput: true, openAccept: '.yaml,.yml,.json,application/json,text/*',
      filename: () => (toYaml() ? 'data.yaml' : 'data.json'),
      mime: () => (toYaml() ? 'text/yaml;charset=utf-8' : 'application/json'),
      sample: () => (toYaml() ? JSON_SAMPLE : YAML_SAMPLE),
      transform: async (text) => {
        const yaml = await getYaml();
        try {
          if (!toYaml()) {
            // A file can hold several documents separated by "---".
            const documents = yaml.loadAll(text);
            return JSON.stringify(documents.length === 1 ? documents[0] : documents, null, 2);
          }
          return yaml.dump(parseJson(text), { lineWidth: 120, noRefs: true });
        } catch (err) {
          // js-yaml reports a snippet; the line and column are enough here.
          throw err.mark ? new Error(`${err.reason} (line ${err.mark.line + 1}, column ${err.mark.column + 1})`) : err;
        }
      },
      options: () => segmented('yaml-direction', [['to-json', 'YAML to JSON'], ['to-yaml', 'JSON to YAML']], settings.direction, (value) => {
        settings.direction = value;
        tool.setOutputLabel(toYaml() ? 'YAML' : 'JSON');
        tool.input.placeholder = toYaml() ? 'Paste JSON here' : 'Paste YAML here';
        tool.run();
      }, { label: 'Direction' }),
    });
    root.append(tool.el);
    if (ctx.text) tool.set(ctx.text);
    else if (ctx.files.length) ctx.files[0].text().then(tool.set);
  },
};
