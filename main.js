const vertexShaderSource = `#version 300 es

layout(location=0) in vec2 aPosition;
layout(location=1) in vec2 aInstanceOffset;
layout(location=2) in vec3 aInstanceColor;
layout(location=3) in float aInstancePointSize;

// NEW: A uniform variable to receive the angle from JavaScript
uniform float uAngle;
uniform float uPosition;
uniform float uScale;

out vec3 vColor;

void main()
{
    // Create a 2D rotation matrix
    float c = cos(uAngle);
    float s = sin(uAngle);
    mat2 rotationMatrix = mat2(c, s, -s, c); // GLSL matrices are column-major

    // Apply the rotation to the original position
    vec2 rotatedPosition = rotationMatrix * aPosition;

    // The rest is the same: apply the instance offset to the *rotated* position
    vec2 trans = vec2(uPosition, 0.0);
    vec2 disp = (trans + aInstanceOffset);
    gl_Position = vec4(rotatedPosition * uScale + disp, 0.0, 1.0);
    gl_PointSize = aInstancePointSize;
    vColor = aInstanceColor;
}`;

const fragementShaderSource = `#version 300 es
precision mediump float;

in vec3 vColor;
out vec4 fragColor;

void main()
{
    fragColor = vec4(vColor, 1.0);
}
`;

const canvas = document.querySelector('canvas');
const gl = canvas.getContext('webgl2');

const program = gl.createProgram();

const vertexShader = gl.createShader(gl.VERTEX_SHADER);
gl.shaderSource(vertexShader, vertexShaderSource);
gl.compileShader(vertexShader);
gl.attachShader(program, vertexShader);

const fragementShader = gl.createShader(gl.FRAGMENT_SHADER);
gl.shaderSource(fragementShader, fragementShaderSource);
gl.compileShader(fragementShader);
gl.attachShader(program, fragementShader);

gl.linkProgram(program);

if(!gl.getProgramParameter(program, gl.LINK_STATUS))
{
    console.log(gl.getShaderInfoLog(vertexShader));
    console.log(gl.getShaderInfoLog(fragementShader));
}

gl.useProgram(program);
// const shaderProgram = /* your compiled and linked program */;
const uAngleLocation = gl.getUniformLocation(program, "uAngle");
const uPosition = gl.getUniformLocation(program, "uPosition");
const uScale = gl.getUniformLocation(program, "uScale");
let drawMode = gl.TRIANGLES;

// NEW: Add this variable to track the angle
var windmillAngle = 1.0; 
var currentAngle = windmillAngle;

function createOvalVert(r_x, r_y, segments)
{
    const vertices = [];
    for(let i = 0; i<segments; i++)
    {
        const angle = (i/segments) * 2 * Math.PI;
        const x = Math.cos(angle) * r_x;
        const y = Math.sin(angle) * r_y;
        vertices.push(x, y);
    }

    vertices.push(0,0);
    return new Float32Array(vertices);
}

function createRect(width, height){
    const w2 = width/2;
    const h2 = height/2;

    const vertices =[
        -w2, h2,
        w2, h2,
        w2, -h2,
        -w2, -h2,
        0, 0,
    ];
    return new Float32Array(vertices);
}

function createTrap(botWidth, topWidth, height)
{
    const bw2 = botWidth/2;
    const tw2 = topWidth/2;
    const h2 = height/2;
    const vertices = [
        -tw2, h2,
        tw2, h2,
        bw2, -h2,
        -bw2, -h2,
        0, 0
    ];
    return new Float32Array(vertices);
}

function createTriangle(xa, ya, xb, yb, xc, yc)
{
    const centrex = (xa + xb + xc)/3;
    const centrey = (ya + yb + yc)/3;
    const vertices = [
        xa, ya,
        xb, yb,
        xc, yc,
        centrex, centrey,
    ];
    return new Float32Array(vertices);
}

function createLines(xx, yy, x, y)
{
    const vertices = [
        xx, yy,
        x, y
    ];
    return new Float32Array(vertices);
}

function createIndices(numTotalVertices, drawMode)
{
    const indices = [];
    const numOutervertices = numTotalVertices-1;
    const centerIndex = numTotalVertices-1;

    switch(drawMode)
    {
        case gl.TRIANGLES:
            for(let i = 0; i<numOutervertices; i++)
            {
                const nextI = (i+1)%numOutervertices;
                indices.push(centerIndex, i, nextI);
            }
            break;
        
        case gl.LINES:
            for(let i = 0; i<numOutervertices; i++)
            {
                const nextI = (i+1)%numOutervertices;
                indices.push(centerIndex, i);

                indices.push(i, nextI);
            }
            break;

        case gl.POINTS:
            for(let i = 0; i<numTotalVertices; i++)
            {

                indices.push(i);
            }
            break;
    }

    return new Uint16Array(indices);
}

function drawInstancedShape(shapeVertices, shapeIndices, instanceInformation, drawMode)
{
    const vertexBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, shapeVertices, gl.STATIC_DRAW);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(0);

    const indexBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, shapeIndices, gl.STATIC_DRAW);

    const { offsets, colors, pointSize } = instanceInformation;
    const numInst = offsets.length/2;

    const instanceOffsetbuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, instanceOffsetbuffer);
    gl.bufferData(gl.ARRAY_BUFFER, offsets, gl.STATIC_DRAW);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribDivisor(1, 1);

    const instanceColorBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, instanceColorBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, colors, gl.STATIC_DRAW);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribDivisor(2, 1);

    if(drawMode === gl.POINTS)
    {
        const instancePointSizeBuffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, instancePointSizeBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, pointSize, gl.STATIC_DRAW);
        gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(3);
        gl.vertexAttribDivisor(3, 1);
    }

    gl.drawElementsInstanced(
        drawMode,
        shapeIndices.length,
        gl.UNSIGNED_SHORT,
        0,
        numInst
    );
}

gl.clearColor(0.1, 0.1, 0.1, 0.1);
gl.clear(gl.COLOR_BUFFER_BIT);


const firstGroup = {
    instanceOffsets : new Float32Array([-.4, .2]),
    instanceColors : new Float32Array([1, 0, 0]),
    pointSize : new Float32Array([5]),
};

const secondGroup = {
    instanceOffsets : new Float32Array([-.4, -.2]),
    instanceColors : new Float32Array([1, 0, 0]),
    pointSize : new Float32Array([5]),
};

const ovalGroup = {
    offsets: new Float32Array([0.0, 0.0]),
    colors: new Float32Array([0.2, .8, .4]),
    pointSize : new Float32Array([5.0]),
};

const pointovalGroup = {
    offsets: new Float32Array([-0.9, .6]),
    colors: new Float32Array([0.51, 0.51, 0.51]),
    pointSize: new Float32Array([5.0]),
};

const pointovalGroup2 = {
    offsets: new Float32Array([-0.7, .55]),
    colors: new Float32Array([1, 1, 1,]),
    pointSize: new Float32Array([5.0]),
};

const pointovalGroup3 = {
    offsets: new Float32Array([-0.5, .55]),
    colors: new Float32Array([0.51, 0.51, 0.51]),
    pointSize: new Float32Array([5.0]),
};

const lowerRect = {
    offsets: new Float32Array([-0.75, -0.75]),
    colors: new Float32Array([0.5625, 0.9296875, 0.5625]),
    pointSize: new Float32Array([5.0])
};

const upperRect = {
    offsets: new Float32Array([-0.75, 0.75]),
    colors: new Float32Array([0, 0, 0]),
    pointSize: new Float32Array([5.0])
};

const riverRect = {
    offsets: new Float32Array([0, -0.19]),
    colors: new Float32Array([0, 0, 1]),
    pointSize: new Float32Array([5.0])
};

function drawMountain(sizeM, x, y, drawMode)
{
    const triMain = {
    offsets: new Float32Array([x, y]),
    colors: new Float32Array([0.58203125, 0.46484375, 0.31640625]),
    pointSize: new Float32Array([5.0])
    };

    const triSide = {
    offsets: new Float32Array([x, y]),
    colors: new Float32Array([0.5, 0.359375, 0.2578125]),
    pointSize: new Float32Array([5.0])
    };

    const ax = -0.1/sizeM;
    const ay = 0.25/sizeM;
    const bx = -0.55/sizeM; // left vert
    const by = -0.025/sizeM;
    const cx = .6/sizeM;
    const cy = -.025/sizeM;

    const vertMain = createTriangle(ax,ay, bx, by, cx, cy);
    const indMain = createIndices(vertMain.length/2, drawMode);
    drawInstancedShape(vertMain, indMain, triMain, drawMode);

    const ccx = (6*bx + cx)/7;

    const vertSide = createTriangle(ax, ay, bx, by, ccx, cy);
    const indSide = createIndices(vertSide.length/2, drawMode);
    drawInstancedShape(vertSide, indSide, triSide, drawMode);
}

function drawTree(sizeM, x, y,drawMode)
{
    const triUp = {
        offsets: new Float32Array([x, y]),
        colors: new Float32Array([0.39453125, 0.796875, 0.30078125]),
        pointSize: new Float32Array([5.0])
    };

    const triMid = {
        offsets: new Float32Array([x, y-0.06/sizeM]),
        colors: new Float32Array([0.30078125, 0.6953125, 0.30078125]),
        pointSize: new Float32Array([5.0])
    };

    const triLow = {
        offsets: new Float32Array([x, y-0.12/sizeM]),
        colors: new Float32Array([0.0, 0.59765625, 0.30078125]),
        pointSize: new Float32Array([5.0])
    };

    const trunk = {
        offsets: new Float32Array([x, y-0.2/sizeM]),
        colors: new Float32Array([0.5, 0.296875, 0.296875]),
        pointSize: new Float32Array([5.0]) 
    };
    
    const ay = 0.3/sizeM;
    const bx = -0.255/sizeM; // left vert
    const by = -0.025/sizeM;
    const cx = .255/sizeM;
    const cy = -.025/sizeM;
    const ax = (bx+cx)/2;

    const aay = 0.3/(sizeM+0.1);
    const bbx = -0.255/(sizeM+0.1); // left vert
    const bby = -0.025/(sizeM+0.1);
    const ccx = .255/(sizeM+0.1);
    const ccy = -.025/(sizeM+0.1);
    const aax = (bbx+ccx)/2; 
    
    const aaay = 0.3/(sizeM+0.2);
    const bbbx = -0.255/(sizeM+0.2); // left vert
    const bbby = -0.025/(sizeM+0.2);
    const cccx = .255/(sizeM+0.2);
    const cccy = -.025/(sizeM+0.2);
    const aaax = (bbbx+cccx)/2;

    const width = 0.06/sizeM;
    const height = 0.47/sizeM;
    const trunkVert = createRect(width, height);
    const indTrunk = createIndices(trunkVert.length/2, drawMode);
    drawInstancedShape(trunkVert, indTrunk, trunk, drawMode);

    const verttriLow = createTriangle(aaax,aaay, bbbx, bbby, cccx, cccy);
    const indtriLow = createIndices(verttriLow.length/2, drawMode);
    drawInstancedShape(verttriLow, indtriLow, triLow, drawMode);

    const verttriMid = createTriangle(aax,aay, bbx, bby, ccx, ccy);
    const indtriMid = createIndices(verttriMid.length/2, drawMode);
    drawInstancedShape(verttriMid, indtriMid, triMid, drawMode);

    const verttriUp = createTriangle(ax,ay, bx, by, cx, cy);
    const indtriUp = createIndices(verttriUp.length/2, drawMode);
    drawInstancedShape(verttriUp, indtriUp, triUp, drawMode);
}

function drawBoat(sizeM, x, y, sailColor,drawMode)
{
    const body = {
        offsets: new Float32Array([x, y]),
        colors: new Float32Array([1, 1, 1]),
        pointSize: new Float32Array([5.0]) 
    };

    const mast = {
        offsets: new Float32Array([x, y+0.25/sizeM]),
        colors: new Float32Array([0, 0, 0]),
        pointSize: new Float32Array([5.0]) 
    };

    const sail = {
        offsets: new Float32Array([x, y+0.2/sizeM]),
        colors: sailColor,
        pointSize: new Float32Array([5.0]) 
    };

    const cord = {
        offsets: new Float32Array([x, y]),
        colors: new Float32Array([0, 0, 0]),
        pointSize: new Float32Array([5.0]) 
    };

    const topw = 0.4/sizeM;
    const botw = 0.3/sizeM;
    const hb = 0.1/sizeM;

    const ax = 0/sizeM;
    const bx = 0/sizeM;
    const cx = 0.3/sizeM;
    const ay = 0.3/sizeM;
    const by = -0.1/sizeM;
    const cy = ((ay+by)/2)/sizeM;

    const cordVert = createLines(0/sizeM, 0.5/sizeM, -0.18/sizeM, 0.01/sizeM);
    const cordIndices = createIndices(cordVert.length/2, gl.LINES);

    gl.useProgram(program);
    gl.uniform1f(uAngleLocation, 0.0);
    gl.uniform1f(uPosition, x);
    drawInstancedShape(cordVert, cordIndices, cord, gl.LINES);

    const sailVert = createTriangle(ax, ay, bx,by, cx, cy);
    const sailInd = createIndices(sailVert.length/2, drawMode);
    drawInstancedShape(sailVert, sailInd, sail, drawMode);

    const mastVert = createRect(topw/20, hb*6);
    const mastInd = createIndices(mastVert.length/2, drawMode);
    drawInstancedShape(mastVert, mastInd, mast, drawMode);

    const bodyVert = createTrap(botw, topw, hb);
    const indBody = createIndices(bodyVert.length/2, drawMode);
    drawInstancedShape(bodyVert, indBody, body, drawMode);
}

//229, 128, 255
const upperRectangleVertex = createRect(4, 1.55);
const solidRectInd = createIndices(upperRectangleVertex.length/2, drawMode);

const rectangleVertices = createRect(4, 1.55);
const upperRectInd = createIndices(rectangleVertices.length/2, drawMode);

const ovSize = 0.5;
const ovalVert = createOvalVert(0.35*ovSize, 0.17*ovSize, 30);
const IndicesOval = createIndices(ovalVert.length/2, drawMode);


const ovSize2 = 0.45;
const ovalVert2 = createOvalVert(0.35*ovSize2, 0.17*ovSize2, 30);
const IndicesOval2 = createIndices(ovalVert2.length/2, drawMode);


const ovSize3 = 0.3;
const ovalVert3 = createOvalVert(0.35*ovSize3, 0.18*ovSize3, 30);
const IndicesOval3 = createIndices(ovalVert3.length/2, drawMode);

const riververt = createRect(2, 0.25);
const riverInd = createIndices(riververt.length/2, drawMode);

const sail1 = new Float32Array([1, 0, 0]);
const sail2 = new Float32Array([0.78515625, 0.2265625, 0.94921875]);

const lane = {
    offsets: new Float32Array([0, 0]),
    colors: new Float32Array([0.39453125, 0.69140625, 0.19921875]),
    pointSize: new Float32Array([5.0]),
};
const laneVert = new Float32Array([
    -.3, -.315,
    -0,-.315,
    -0.05, -1,
    1*2, -0.5*2
]);

function drawBush(sizeM, x, y, r_x, r_y, bushColor,drawMode)
{
    const bush = {
        offsets: new Float32Array([x, y]),
        colors: bushColor,
        pointSize: new Float32Array([5.0]),
    }

    const bushVert  = createOvalVert(r_x*sizeM, r_y*sizeM, 30);
    const bushInd = createIndices(bushVert.length/2, drawMode);
    drawInstancedShape(bushVert, bushInd, bush, drawMode);  
}

const bush1 = new Float32Array([0.39453125, 0.69140625, 0.19921875]);
const bush2 = new Float32Array([0.0, 0.59765625, 0.0]);
const bush3 = new Float32Array([0.0, 0.39453125, 0.0]);

function drawHouse(sizeM, x, y, drawMode)
{
    const face = {
        offsets: new Float32Array([x, y]),
        colors: new Float32Array([1, 1, 1]),
        pointSize: new Float32Array([5.0])
    };

    const roof = {
        offsets: new Float32Array([x, y + 0.2/sizeM]),
        colors: new Float32Array([1, 0, 0]),
        pointSize: new Float32Array([5.0])
    };

    const win1 = {
        offsets: new Float32Array([x - 0.13/sizeM, y + 0.025/sizeM]),
        colors: new Float32Array([0.9, 0.65140625, 0.0]),
        pointSize: new Float32Array([5.0])
    };

    const win2 = {
        offsets: new Float32Array([x + 0.13/sizeM, y + 0.025/sizeM]),
        colors: new Float32Array([0.9, 0.65140625, 0.0]),
        pointSize: new Float32Array([5.0])
    };

    const win3 = {
        offsets: new Float32Array([x , y- 0.045/sizeM]),
        colors: new Float32Array([0.9, 0.65140625, 0.0]),
        pointSize: new Float32Array([5.0])
    };

    const faceVert = createRect(0.45/sizeM, 0.2/sizeM);
    const faceInd = createIndices(faceVert.length/2, drawMode);
    drawInstancedShape(faceVert, faceInd, face, drawMode);

    const roofVert = createTrap(0.55/sizeM, 0.35/sizeM, 0.2/sizeM);
    const roofInd = createIndices(roofVert.length/2, drawMode);
    drawInstancedShape(roofVert, roofInd, roof, drawMode);

    const win1vert = createRect((0.51/sizeM)/8, (0.51/sizeM)/8);
    const win1Ind = createIndices(win1vert.length/2, drawMode);
    drawInstancedShape(win1vert, win1Ind, win1, drawMode);

    const win2vert = createRect((0.51/sizeM)/8, (0.51/sizeM)/8);
    const win2Ind = createIndices(win2vert.length/2, drawMode);
    drawInstancedShape(win2vert, win2Ind, win2, drawMode);

    const win3vert = createRect((0.51/sizeM)/8, (0.9/sizeM)/8);
    const win3Ind = createIndices(win3vert.length/2, drawMode);
    drawInstancedShape(win3vert, win3Ind, win3, drawMode);
}

function drawCar(sizeM, x, y,drawMode)
{
    const body = {
        offsets: new Float32Array([x, y]),
        colors: new Float32Array([0.0, 0.49609375, 0.89453125]),
        pointSize: new Float32Array([5.0])
    };

    const bush = {
        offsets: new Float32Array([x, y+0.06/sizeM]),
        colors: new Float32Array([0.0, 0.30078125, 0.6953125]),
        pointSize: new Float32Array([5.0]),
    }

    const face = {
        offsets: new Float32Array([x, y+0.06/sizeM]),
        colors: new Float32Array([0.79296875, 0.796875, 0.89453125]),
        pointSize: new Float32Array([5.0])
    };

    const dist = 0.1;
    const height = -.07;
    const w1 = {
        offsets: new Float32Array([x-dist/sizeM, y+height/sizeM]),
        colors: new Float32Array([0, 0, 0]),
        pointSize: new Float32Array([5.0]),
    }

    const w2 = {
        offsets: new Float32Array([x+dist/sizeM, y+height/sizeM]),
        colors: new Float32Array([0, 0, 0]),
        pointSize: new Float32Array([5.0]),
    }

    const h1 = {
        offsets: new Float32Array([x-dist/sizeM, y+height/sizeM]),
        colors: new Float32Array([0.49609375, 0.49609375, 0.49609375]),
        pointSize: new Float32Array([5.0]),
    }

    const h2 = {
        offsets: new Float32Array([x+dist/sizeM, y+height/sizeM]),
        colors: new Float32Array([0.49609375, 0.49609375, 0.49609375]),
        pointSize: new Float32Array([5.0]),
    }

    const bushVert  = createOvalVert(0.35/2.5, 0.24/2.5, 30);
    const bushInd = createIndices(bushVert.length/2, drawMode);
    drawInstancedShape(bushVert, bushInd, bush, drawMode);

    const faceVert = createRect(0.17/sizeM, 0.1/sizeM);
    const faceInd = createIndices(faceVert.length/2, drawMode);
    drawInstancedShape(faceVert, faceInd, face, drawMode);

    const w1Vert  = createOvalVert(0.1/2.5, 0.1/2.5, 30);
    const w1Ind = createIndices(w1Vert.length/2, drawMode);
    drawInstancedShape(w1Vert, w1Ind, w1, drawMode);

    const w2Vert  = createOvalVert(0.1/2.5, 0.1/2.5, 30);
    const w2Ind = createIndices(w2Vert.length/2, drawMode);
    drawInstancedShape(w2Vert, w2Ind, w2, drawMode);

    const h1Vert  = createOvalVert(0.08/2.5, 0.08/2.5, 30);
    const h1Ind = createIndices(h1Vert.length/2, drawMode);
    drawInstancedShape(h1Vert, h1Ind, h1, drawMode);

    const h2Vert  = createOvalVert(0.08/2.5, 0.08/2.5, 30);
    const h2Ind = createIndices(h2Vert.length/2, drawMode);
    drawInstancedShape(h2Vert, h2Ind, h2, drawMode);

    const botw = 0.45/sizeM;
    const topw = 0.35/sizeM;
    const hb = 0.1/sizeM;

    const bodyVert = createTrap(botw, topw, hb);
    const indBody = createIndices(bodyVert.length/2, drawMode);
    drawInstancedShape(bodyVert, indBody, body, drawMode);
}

function create_star(x, c)
{
    const vertices = [
        0, x,
        x/c, x/c,
        x, 0,
        x/c,-1*x/c,
        0, -1*x,
        -1*x/c,-1*x/c,
        -1*x, 0,
        -1*x/c, 1*x/c,
        0,0

    ];
    return new Float32Array(vertices);
}

function draw_Star(x, y, z, c, sizeM,drawMode)
{
    const star = {
        offsets: new Float32Array([x, y]),
        colors: new Float32Array([1, 1, 1]),
        pointSize: new Float32Array([5.0])
    };

    const starVert = create_star(z*sizeM, c);
    const starind = createIndices(starVert.length/2, drawMode);
    gl.useProgram(program);
    gl.uniform1f(uAngleLocation, 0.0);
    gl.uniform1f(uPosition, 0.0);
    gl.uniform1f(uScale, sizeM);
    drawInstancedShape(starVert, starind, star, drawMode);
}

function drawMoon(sizeM, x, y, r_x, currentAngle,drawMode)
{
    const bush = {
        offsets: new Float32Array([x, y]),
        colors: new Float32Array([1, 1, 1]),
        pointSize: new Float32Array([5.0]),
    }

    const line1 = {
        offsets: new Float32Array([x, y]),
        colors: new Float32Array([1, 1, 1]),
        pointSize: new Float32Array([5.0]) 
    };
    
    const bushVert  = createOvalVert(r_x*sizeM, r_x*sizeM, 30);
    const bushInd = createIndices(bushVert.length/2, drawMode);
    gl.useProgram(program);
    gl.uniform1f(uAngleLocation, 0.0);
    gl.uniform1f(uPosition, 0.0);
    drawInstancedShape(bushVert, bushInd, bush, drawMode);

    const upR = + r_x*0.95;
    const upL = - r_x*0.95;
    const doR = + r_x*0.95;
    const doL =- r_x*0.95;
    
    const line1Vert = createLines(upR, doR, upL, doL);
    const line1Ind = createIndices(line1Vert.length/2, gl.LINES);
    gl.useProgram(program);
    gl.uniform1f(uAngleLocation, currentAngle);
    gl.uniform1f(uPosition, 0.0);
    drawInstancedShape(line1Vert, line1Ind, line1, gl.LINES)

    const line2Vert = createLines(upL, doR, upR, doL);
    const line2Ind = createIndices(line2Vert.length/2, gl.LINES);
    drawInstancedShape(line2Vert, line2Ind, line1, gl.LINES);
    
    const line3Vert = createLines(0, r_x*1.3, 0, r_x*-1.3);
    const line3Ind = createIndices(line3Vert.length/2, gl.LINES);
    drawInstancedShape(line3Vert, line3Ind, line1, gl.LINES);

    const line4Vert = createLines(r_x*1.3, 0, r_x*-1.3, 0);
    const line4Ind = createIndices(line4Vert.length/2, gl.LINES);
    drawInstancedShape(line4Vert, line4Ind, line1, gl.LINES);
}

function drawPillar(sizeM, x, y, drawMode)
{
    const pillar = {
        offsets: new Float32Array([x, y-.4/sizeM]),
        colors: new Float32Array([0.1953125, 0.1953125, 0.1953125]),
        pointSize: new Float32Array([5.0])
    };

    const pillarVert = createRect(0.05/sizeM, 0.8/sizeM);
    const pillarInd = createIndices(pillarVert.length/2, drawMode);
    drawInstancedShape(pillarVert, pillarInd, pillar, drawMode);
}

function drawWindMill(sizeM, x, y, angle, drawMode)
{
    const vertices = new Float32Array([
        0, 0,
        -.3, .05, //7
        -.3, -.05, //8
        .05, .3, //1
        -.05, .3, //2 
        .05, -.3, //3
        -.05,-.3, //4
        .3, .05, //5
        .3, -.05, //6
    ]).map(v => v/sizeM);

    const numVert = vertices.length/2;
    const indices = [];
    const numOutVert = numVert - 1;
    const centerIndex = 0;

   

    switch(drawMode)
    {
        case gl.TRIANGLES:
            for(let i = 1; i<numOutVert-2; i+=2)
            {
                const nextI = (i+1)%numOutVert;
                indices.push(centerIndex, i, nextI);
            }

            indices.push(centerIndex, 7, 8);
            break;
        
        case gl.LINES:
            for(let i = 0; i<=numOutVert; i+=2)
            {
                const nextI = (i+1)%numOutVert;
                indices.push(centerIndex, i);

                indices.push(i, nextI);
            }
            break;

        case gl.POINTS:
            for(let i = 0; i<vertices.length; i++)
            {

                indices.push(i);
            }
            break;
    }

    const windMill = {
        offsets:new Float32Array([x, y]),
        colors:new Float32Array([0.6953125, 0.69140625, 0.0]),
        pointSize : new Float32Array([5.0])
    };

    const windMillInd = new Uint16Array(indices);

    gl.useProgram(program);

    gl.uniform1f(uAngleLocation, angle);
    gl.uniform1f(uPosition, 0.0);
    gl.uniform1f(uScale, 1.0);
    drawInstancedShape(vertices, windMillInd, windMill, drawMode);

    const dynamo = {
        offsets: new Float32Array([x, y]),
        colors: new Float32Array([0, 0, 0]),
        pointSize: new Float32Array([5.0])
    };

    const dynVert = createOvalVert(0.035/sizeM, 0.035/sizeM, 30);
    const dynInd = createIndices(dynVert.length/2, drawMode);
    drawInstancedShape(dynVert, dynInd, dynamo, drawMode);
}

const riverLine = {
        offsets: new Float32Array([-.9, -.2, -.3, -.11, 0.55, -.25]),
        colors: new Float32Array([0.51015625, 0.725, 0.84921875, 0.51015625, 0.725, 0.84921875, 0.51015625, 0.725, 0.84921875]),
        pointSize: new Float32Array([5.0, 5, 5]) 
    };

const riverLineVert = createLines(0, 0, 0.3 ,0);
const riverLineInd = createIndices(riverLineVert.length/2, gl.LINES);

var xboat1 = 0.8;
var xboat2 = -0.8;
var size1 = 0.3;
var size2 = 0.3;
var size3 = 0.5;
var size4 = 0.25;
var size5 = 0.25;

function drawScene(drawMode, windmillAngle)
{
    gl.uniform1f(uAngleLocation, 0.0);
    gl.uniform1f(uPosition, 0.0);
    gl.uniform1f(uScale, 1.0);
    drawInstancedShape(upperRectangleVertex, solidRectInd, lowerRect, drawMode);
    drawInstancedShape(rectangleVertices, upperRectInd, upperRect, drawMode);
    drawInstancedShape(ovalVert, IndicesOval, pointovalGroup, drawMode);
    drawInstancedShape(ovalVert2, IndicesOval2, pointovalGroup2, drawMode);
    drawInstancedShape(ovalVert3, IndicesOval3, pointovalGroup3, drawMode);
    drawMountain(1.5, 0.8, -0.009,drawMode);
    drawMountain(1.2, -0.7, -0.005,drawMode);
    drawMountain(1, 0, 0,drawMode);
    drawInstancedShape(riververt, riverInd, riverRect, drawMode);
    drawTree(1.18, 0.72, 0.33,drawMode);
    drawTree(1, 0.4, 0.4,drawMode);
    drawTree(1.35, 0.15, 0.285,drawMode);
    const laneindices = createIndices(laneVert.length/2, drawMode);
    drawInstancedShape(laneVert, laneindices, lane, drawMode);
    drawInstancedShape(riverLineVert, riverInd, riverLine, gl.LINES);
    drawBush(0.45, 0.8, -.55, 0.17, 0.17, bush1,drawMode);
    drawBush(0.45, 0.96, -.58, 0.3, 0.21, bush2,drawMode);
    drawBush(0.25, -1, -.55, 0.17, 0.17, bush1,drawMode);
    drawBush(0.35, -.5, -.55, 0.35, 0.17, bush1,drawMode);
    drawBush(0.35, -.46, -1.02, 0.35, 0.17, bush1,drawMode);
    drawBush(0.2, -.2, -.57, 0.3, 0.21, bush3,drawMode);
    drawBush(0.2, 0.025, -1.01, 0.4, 0.21, bush3,drawMode);
    drawBush(0.3, -0.9, -.54, 0.3, 0.21, bush2,drawMode);
    drawBush(0.35, -0.33, -.55, 0.34, 0.21, bush2,drawMode);
    drawBush(0.55, -0.2, -1.02, 0.4, 0.21, bush2,drawMode);
    
    
    drawBoat(3.5, xboat1, -0.1, sail2,drawMode);
    drawBoat(1.95, xboat2, -0.2, sail1,drawMode);
    
    gl.uniform1f(uAngleLocation, 0.0);
    gl.uniform1f(uPosition, 0.0);
    drawHouse(1, -.66, -0.52,drawMode);
    drawCar(1, -.56, -.765,drawMode);
    drawPillar(2, 0.35, 0,  drawMode);
    drawPillar(1.5, 0.6, 0, drawMode);
    
    drawMoon(1, -0.75, 0.8, 0.1, currentAngle, drawMode);
    drawWindMill(2, 0.35, 0,  windmillAngle, drawMode);
    drawWindMill(1.5, 0.6, 0,  windmillAngle, drawMode);

    draw_Star(-0.23, .65, 0.1, 8,size1,drawMode);
    draw_Star(-0.4, .75, 0.1, 8,size2,drawMode);
    draw_Star(0.2, .82, 0.1, 8,size3,drawMode);
    draw_Star(0.4, .95, 0.1, 8, size4,drawMode);
    draw_Star(-0.27, .52, 0.1, 8, size5,drawMode);
}

drawScene(drawMode);
function redraw(newMode) {
    var xboat1 = 0.4;
    var xboat2 = -0.4;
    var size1 = 0.3;
    var size2 = 0.3;
    var size3 = 0.5;
    var size4 = 0.25;
    var size5 = 0.25;
    var windmillAngle = 1.0; 
    var currentAngle = windmillAngle;
    drawMode = newMode;
    console.log(currentAngle);
    console.log(windmillAngle);
    console.log(xboat1);
    console.log(xboat2);
    gl.clear(gl.COLOR_BUFFER_BIT);
    drawScene(drawMode, windmillAngle);
}

function animateWindMills() {
    const angleIncrement = 0.01;
    const animate = () => {
        windmillAngle -= angleIncrement;
        currentAngle += angleIncrement;

        xboat1 = 0.4*Math.sin(currentAngle);
        xboat2 = -0.4*Math.sin(currentAngle/2);

        size1 = 0.4 - 0.1*Math.sin(currentAngle);
        size2 = 0.4 - 0.1*Math.sin(currentAngle);
        size3 = 0.6 - 0.1*Math.sin(currentAngle);
        size4 = 0.35 - 0.1*Math.sin(currentAngle);
        size5 = 0.35 - 0.1*Math.sin(currentAngle);

        gl.clear(gl.COLOR_BUFFER_BIT);
        drawScene(drawMode, windmillAngle);
        requestAnimationFrame(animate);
    };
    requestAnimationFrame(animate);
}

document.getElementById("trianglesBtn").addEventListener("click", () => {
    redraw(gl.TRIANGLES);
});

document.getElementById("linesBtn").addEventListener("click", () => {
    redraw(gl.LINES);
});

document.getElementById("pointsBtn").addEventListener("click", () => {
    redraw(gl.POINTS);
});
animateWindMills();