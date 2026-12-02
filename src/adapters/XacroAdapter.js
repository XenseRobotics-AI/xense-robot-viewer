/**
 * Xacro Adapter
 *
 * Parses ROS Xacro files and converts them to URDF format using xacro-parser.
 *
 * Supported Features:
 * - Property definitions and substitutions (xacro:property)
 * - Macro definitions with parameters (xacro:macro)
 * - Conditional blocks (xacro:if, xacro:unless)
 * - File inclusions (xacro:include) with package:// and relative paths
 * - Python-style boolean constants (True/False)
 * - Arithmetic expressions and property evaluation
 *
 * Compatibility:
 * - ROS Jade and later (inOrder=true, requirePrefix=true, localProperties=true)
 * - Automatically injects True/False constants for compatibility with ROS xacro files
 *
 * Usage:
 * - Upload all related xacro files (main file and included files)
 * - The adapter automatically resolves file inclusions from the uploaded file map
 * - Mesh files are resolved using package:// paths or relative paths
 */
import { XacroParser } from 'xacro-parser';
import { directory } from '../inspection/AssetPaths.js';

export class XacroAdapter {
    static async expand(content, path, workspace) {
        const parser = new XacroParser();
        parser.workingPath = '/' + directory(path);
        parser.rospackCommands = {
            find: name => workspace.packageRoot(name),
            'find-pkg-share': name => workspace.packageRoot(name)
        };
        parser.getFileContents = async reference => {
            const file = workspace.resolve(reference);
            if (!file) throw new Error(reference);
            return file.text();
        };
        const args = this.extractXacroArguments(content);
        parser.arguments = { DEBUG: 'false', SELF_COLLIDE: 'false', ...args };
        let document = await parser.parse(this.injectBooleanConstants(content));
        const error = document.querySelector('parsererror');
        if (error) throw new Error(error.textContent);
        if (document.documentElement.tagName !== 'robot') throw new Error('Expected a URDF <robot> element');
        if (!document.querySelector('robot > link')) {
            const component = this.componentPreview(content);
            if (!component) return null;
            document = await parser.parse(this.injectBooleanConstants(component));
            if (!document.querySelector('robot > link:not([name="__viewer_mount__"])')) return null;
        }

        document.querySelectorAll('gazebo, transmission').forEach(node => node.remove());
        this.removeEmptyGeometry(document);
        this.cleanXMLNodes(document.documentElement);
        return new XMLSerializer().serializeToString(document).replace(/\sxmlns=""/g, '');
    }

    // Instantiate only the component defined by the selected file. The temporary
    // mounting frame has no geometry and is never written to the source file.
    static componentPreview(content) {
        const doc = new DOMParser().parseFromString(content, 'application/xml');
        const robot = doc.documentElement;
        const macros = [...robot.children].filter(el => el.tagName === 'xacro:macro');
        const macro = macros.length === 1 ? macros[0]
            : macros.find(el => el.getAttribute('name') === robot.getAttribute('name'));
        if (!macro) return null;

        const name = macro.getAttribute('name');
        const call = doc.createElementNS(macro.namespaceURI, 'xacro:' + name);
        const params = (macro.getAttribute('params') || '').match(/[^\s']+('[^']*')?/g) || [];
        for (const param of params) {
            if (param.includes('=')) continue;
            if (param === 'parent') {
                const mount = doc.createElement('link');
                mount.setAttribute('name', '__viewer_mount__');
                robot.appendChild(mount);
                call.setAttribute(param, mount.getAttribute('name'));
            } else if (param === '*origin') {
                call.appendChild(doc.createElement('origin'));
            } else if (param === 'name' || param === 'prefix') {
                call.setAttribute(param, param === 'name' ? name : '');
            } else {
                return null;
            }
        }
        robot.appendChild(call);
        return new XMLSerializer().serializeToString(doc);
    }

    /**
     * Remove visual/collision elements with empty geometry tags
     * xacro-parser may not fully expand conditional geometry (xacro:if)
     * We'll just remove these empty visual elements rather than try to fix them
     * @param {XMLDocument} xmlDoc - XML document to clean
     */
    static removeEmptyGeometry(xmlDoc) {
        // Find all geometry elements
        const geometryElements = xmlDoc.querySelectorAll('geometry');

        geometryElements.forEach(geom => {
            // Check if geometry is empty (no child elements)
            if (!geom.children || geom.children.length === 0) {
                // Find the parent visual or collision element
                let parent = geom.parentNode;
                if (parent) {
                    const grandParent = parent.parentNode;
                    if (grandParent) {
                        if (parent.nodeName === 'visual' || parent.nodeName === 'collision') {
                            // Remove empty visual/collision elements
                            grandParent.removeChild(parent);
                        }
                    }
                }
            }
        });
    }

    /**
     * Recursively clean XML nodes - remove empty text nodes and comments
     * @param {Element} element - Element to clean
     */
    static cleanXMLNodes(element) {
        if (!element || !element.childNodes) return;

        const nodesToRemove = [];

        // Collect nodes to remove
        for (let i = 0; i < element.childNodes.length; i++) {
            const node = element.childNodes[i];

            // Remove comments
            if (node.nodeType === Node.COMMENT_NODE) {
                nodesToRemove.push(node);
            }
            // Remove empty or whitespace-only text nodes
            else if (node.nodeType === Node.TEXT_NODE) {
                if (!node.nodeValue || node.nodeValue.trim() === '') {
                    nodesToRemove.push(node);
                }
            }
            // Recursively clean element nodes
            else if (node.nodeType === Node.ELEMENT_NODE) {
                this.cleanXMLNodes(node);
            }
        }

        // Remove collected nodes
        nodesToRemove.forEach(node => {
            element.removeChild(node);
        });
    }

    /**
     * Inject Python-style boolean constants (True/False) into xacro content
     * Some xacro files use capitalized True/False in conditional expressions
     * The parameters are passed as strings ("True", "False") but compared to constants
     * We define the constants to match the string values for comparison to work
     * @param {string} xacroContent - Original xacro content
     * @returns {string} - Modified xacro content with boolean constants defined
     */
    static injectBooleanConstants(xacroContent) {
        // Find the robot tag opening
        const robotTagMatch = xacroContent.match(/(<robot[^>]*>)/);
        if (!robotTagMatch || /\/\s*>$/.test(robotTagMatch[0])) {
            return xacroContent;
        }

        // Define True/False as string properties for comparison
        // When mirror_dae="True" is passed, it becomes the string "True"
        // We want ${mirror_dae == True} to work, so True must also be "True"
        const booleanProperties = `
    <!-- Injected by XacroAdapter: Python-style boolean constants -->
    <xacro:property name="True" value="True"/>
    <xacro:property name="False" value="False"/>
`;

        const insertPosition = robotTagMatch.index + robotTagMatch[0].length;
        return xacroContent.substring(0, insertPosition) +
               booleanProperties +
               xacroContent.substring(insertPosition);
    }

    /**
     * Extract xacro arguments and their default values from xacro content
     * Xacro files can define arguments using <xacro:arg name="..." default="..."/>
     * These need to be provided to the parser via parser.arguments
     * @param {string} xacroContent - Xacro file content
     * @returns {Object} - Object with argument names as keys and default values
     */
    static extractXacroArguments(xacroContent) {
        const args = {};

        // Match <xacro:arg name="NAME" default="VALUE"/>
        // Also match <arg name="NAME" default="VALUE"/> (without xacro: prefix)
        const argPattern = /<(?:xacro:)?arg\s+name=["']([^"']+)["'](?:\s+default=["']([^"']*)["'])?/g;

        let match;
        while ((match = argPattern.exec(xacroContent)) !== null) {
            const argName = match[1];
            const defaultValue = match[2] || 'false'; // Default to 'false' if no default specified
            args[argName] = defaultValue;
        }

        return args;
    }
}

