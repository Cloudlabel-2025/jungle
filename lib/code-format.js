export function codeParser(path){return /\.html?$/.test(path)?'html':/\.(css|scss)$/.test(path)?'css':/\.json$/.test(path)?'json':/\.[cm]?[jt]sx?$/.test(path)?'babel-ts':null;}
export async function formatCode(path,source){
 const parser=codeParser(path);if(!parser)throw Error('Formatting is available for HTML, CSS, JavaScript, JSX, TypeScript and JSON.');
 const [prettier,babel,estree,html,postcss]=await Promise.all([import('prettier/standalone'),import('prettier/plugins/babel'),import('prettier/plugins/estree'),import('prettier/plugins/html'),import('prettier/plugins/postcss')]);
 return prettier.format(source,{parser,plugins:[babel.default||babel,estree.default||estree,html.default||html,postcss.default||postcss],tabWidth:2,useTabs:false,printWidth:88,singleQuote:true,trailingComma:'all',endOfLine:'lf'});
}
