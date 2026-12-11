import pkg from '../package.json';

/**
 * 全库唯一版本号真相源（自动同步自 package.json），彻底杜绝前端、后端、控制台与浏览器插件版本号不一致
 */
export const FLOW_STUDIO_VERSION: string = pkg.version;
