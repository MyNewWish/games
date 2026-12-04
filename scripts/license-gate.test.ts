import { describe, expect, it } from 'vitest';
import { licenseGate } from './license-gate.ts';

const mitText = `MIT License

Copyright (c) 2014 Someone

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction...`;

const gplText = `                    GNU GENERAL PUBLIC LICENSE
                       Version 3, 29 June 2007

 Copyright (C) 2007 Free Software Foundation, Inc. <https://fsf.org/>`;

const apacheText = `                                 Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/`;

const bsdText = `BSD 3-Clause License

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:`;

const zlibText = `This software is provided 'as-is', without any express or implied
warranty.  In no event will the authors be held liable for any damages
arising from the use of this software.

Permission is granted to anyone to use this software for any purpose,
including commercial applications, and to alter it and redistribute it
freely, subject to the following restrictions:`;

describe('license gate', () => {
  it.each([
    ['MIT', mitText],
    ['Apache-2.0', apacheText],
    ['BSD', bsdText],
    ['zlib', zlibText],
  ])('lets a %s licensed game proceed', (license, text) => {
    expect(licenseGate({ licenseFiles: [{ name: 'LICENSE', text }] })).toEqual({
      verdict: 'proceed',
      license,
    });
  });

  it('stops and asks for a GPL licensed game', () => {
    expect(
      licenseGate({ licenseFiles: [{ name: 'COPYING', text: gplText }] }),
    ).toEqual({ verdict: 'ask', license: 'GPL' });
  });

  it('refuses a game with no license at all', () => {
    expect(licenseGate({ licenseFiles: [] })).toEqual({
      verdict: 'refuse',
      license: 'none',
    });
  });

  it('falls back to the package.json license field', () => {
    expect(licenseGate({ licenseFiles: [], packageLicense: 'MIT' })).toEqual({
      verdict: 'proceed',
      license: 'MIT',
    });
    expect(
      licenseGate({ licenseFiles: [], packageLicense: 'GPL-3.0-only' }),
    ).toEqual({ verdict: 'ask', license: 'GPL' });
  });

  it('asks when the license text is not one it recognises', () => {
    expect(
      licenseGate({
        licenseFiles: [{ name: 'LICENSE', text: 'All rights reserved.' }],
      }),
    ).toEqual({ verdict: 'ask', license: 'unknown' });
  });

  it('asks when files disagree, e.g. MIT code with GPL parts', () => {
    expect(
      licenseGate({
        licenseFiles: [
          { name: 'LICENSE', text: mitText },
          { name: 'COPYING', text: gplText },
        ],
      }),
    ).toEqual({ verdict: 'ask', license: 'GPL' });
  });
});
